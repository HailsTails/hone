import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { lockedDependenciesOf } from "../published-manifest/pnpm-lock.ts";
import {
  type DependencyRanges,
  dependencyRangesOf,
  packageVersionOf,
  peerKindsOf,
  peerNamesOf,
} from "../published-manifest/published-manifest.ts";
import {
  type DeclarationPort,
  declarationFilesOf,
  PUBLIC_TYPE_ENTRIES,
} from "../type-declarations/package-declarations.ts";
import type { BuiltPackage } from "./built-package.ts";
import { bundleInStage } from "./bundle-in-stage.ts";
import type { Bundle, BundlerPort } from "./esbuild-bundler-port.ts";
import { createPackageContents } from "./package-contents.ts";
import { createPackageFailure, mapProblemsToResult } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import {
  bundledPackageCodeOf,
  misplacedEntriesOf,
  undeclaredImportsOf,
  unlockedRangesOf,
} from "./package-guards.ts";
import { externalPackagesOf, type PackagePlan } from "./package-plan.ts";
import { INSTALL_LOCK_PATH, MANIFEST_PATH, readPackageSource } from "./read-package-source.ts";
import { renderCataloguePages } from "./render-catalogue-pages.ts";
import { writePackage } from "./write-package.ts";

export type PackageBuildPorts = {
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly scratch: ScratchFilesPort;
  readonly bundler: BundlerPort;
  readonly declarations: DeclarationPort;
};

type BuildContext = PackageBuildPorts & {
  readonly packageRoot: string;
  readonly outputRoot: string;
};

type Built<Value> = Result<Value, string>;

type Declared = { readonly peers: readonly string[]; readonly ranges: DependencyRanges };

const declaredPackagesOf = (request: Declared): readonly string[] => [
  ...request.peers,
  ...Object.keys(request.ranges),
];

const checkedBundle = (request: {
  readonly plan: PackagePlan;
  readonly declared: readonly string[];
  readonly bundle: Bundle;
}): Built<Bundle> => {
  const undeclared = mapProblemsToResult({
    label:
      "bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency",
    problems: undeclaredImportsOf({ outputs: request.bundle.outputs, declared: request.declared }),
  });
  if (undeclared.outcome === "failed") {
    return undeclared;
  }
  const carried = mapProblemsToResult({
    label:
      "bundle: an output carries an installed package's code, which the package imports by name instead",
    problems: bundledPackageCodeOf({ packageRoots: request.bundle.packageRoots }),
  });
  if (carried.outcome === "failed") {
    return carried;
  }
  const misplaced = mapProblemsToResult({
    label: "bundle: an entry would not find the install root from its own module",
    problems: misplacedEntriesOf({
      entryPoints: request.plan.entryPoints,
      outputs: request.bundle.outputs,
    }),
  });
  return misplaced.outcome === "failed" ? misplaced : { outcome: "ok", value: request.bundle };
};

const lockedRangesOf = (request: {
  readonly lock: PackageFile;
  readonly ranges: DependencyRanges;
}): Built<DependencyRanges> => {
  const locked = lockedDependenciesOf({
    lockText: request.lock.text,
    dependencies: Object.keys(request.ranges),
  });
  if (locked.outcome === "failed") {
    return createPackageFailure({ label: `read ${request.lock.path}`, detail: locked.error });
  }
  const checked = mapProblemsToResult({
    label: `the published dependency ranges do not start at the versions ${INSTALL_LOCK_PATH} locks`,
    problems: unlockedRangesOf({ ranges: request.ranges, locked: locked.value }),
  });
  return checked.outcome === "failed" ? checked : { outcome: "ok", value: request.ranges };
};

const publishedDeclarationsIn = (request: {
  readonly context: BuildContext;
  readonly developmentManifest: string;
}): Promise<Built<readonly PackageFile[]>> => {
  const peers = peerKindsOf({ developmentManifest: request.developmentManifest });
  return peers.outcome === "failed"
    ? Promise.resolve(createPackageFailure({ label: MANIFEST_PATH, detail: peers.error.detail }))
    : declarationFilesOf({
        port: request.context.declarations,
        sourceRoot: request.context.packageRoot,
        entries: PUBLIC_TYPE_ENTRIES,
        requiredPeers: Object.keys(peers.value).filter((peer) => peers.value[peer] === "required"),
      });
};

const packageFilesOf = async (request: {
  readonly context: BuildContext;
}): Promise<Built<readonly PackageFile[]>> => {
  const source = readPackageSource({
    ports: request.context,
    packageRoot: request.context.packageRoot,
  });
  if (source.outcome === "failed") {
    return source;
  }
  const developmentManifest = source.value.developmentManifest;
  const peers = peerNamesOf({ developmentManifest });
  if (peers.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: peers.error.detail });
  }
  const ranges = dependencyRangesOf({ developmentManifest });
  if (ranges.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: ranges.error.detail });
  }
  const locked = lockedRangesOf({ lock: source.value.lock, ranges: ranges.value });
  if (locked.outcome === "failed") {
    return locked;
  }
  const version = packageVersionOf({ developmentManifest });
  if (version.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: version.error.detail });
  }
  const declared = declaredPackagesOf({ peers: peers.value, ranges: locked.value });
  const bundled = await bundleInStage({
    ports: request.context,
    packageRoot: request.context.packageRoot,
    entryPoints: source.value.plan.entryPoints,
    external: externalPackagesOf({ packages: declared }),
  });
  if (bundled.outcome === "failed") {
    return bundled;
  }
  const bundle = checkedBundle({ plan: source.value.plan, declared, bundle: bundled.value });
  if (bundle.outcome === "failed") {
    return bundle;
  }
  const pages = renderCataloguePages({
    ports: request.context,
    packageRoot: request.context.packageRoot,
    copied: source.value.copied,
  });
  if (pages.outcome === "failed") {
    return pages;
  }
  const declarations = await publishedDeclarationsIn({
    context: request.context,
    developmentManifest,
  });
  if (declarations.outcome === "failed") {
    return declarations;
  }
  return createPackageContents({
    plan: source.value.plan,
    bundle: bundle.value,
    copied: source.value.copied,
    pages: pages.value,
    declarations: declarations.value,
    developmentManifest,
    version: version.value,
    typedEntries: PUBLIC_TYPE_ENTRIES,
  });
};

export const buildPackage = async (request: {
  readonly ports: PackageBuildPorts;
  readonly packageRoot: string;
  readonly outputRoot: string;
}): Promise<Built<BuiltPackage>> => {
  const context: BuildContext = {
    ...request.ports,
    packageRoot: request.packageRoot,
    outputRoot: request.outputRoot,
  };
  const files = await packageFilesOf({ context });
  return files.outcome === "failed"
    ? files
    : writePackage({ ports: context, outputRoot: context.outputRoot, files: files.value });
};
