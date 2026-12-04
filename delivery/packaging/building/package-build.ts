import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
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
import type { BundlerPort } from "./esbuild-bundler-port.ts";
import { createPackageContents } from "./package-contents.ts";
import { createPackageFailure } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import { checkBundle, checkLockedRanges } from "./package-guards.ts";
import { externalPackagesOf } from "./package-plan.ts";
import { MANIFEST_PATH, readPackageSource } from "./read-package-source.ts";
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

type ManifestDeclarations = { readonly declared: readonly string[]; readonly version: string };

const createManifestDeclarations = (request: {
  readonly developmentManifest: string;
  readonly lock: PackageFile;
}): Built<ManifestDeclarations> => {
  const peers = peerNamesOf({ developmentManifest: request.developmentManifest });
  if (peers.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: peers.error.detail });
  }
  const ranges = dependencyRangesOf({ developmentManifest: request.developmentManifest });
  if (ranges.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: ranges.error.detail });
  }
  const locked = checkLockedRanges({ lock: request.lock, ranges: ranges.value });
  if (locked.outcome === "failed") {
    return locked;
  }
  const version = packageVersionOf({ developmentManifest: request.developmentManifest });
  return version.outcome === "failed"
    ? createPackageFailure({ label: MANIFEST_PATH, detail: version.error.detail })
    : {
        outcome: "ok",
        value: {
          declared: declaredPackagesOf({ peers: peers.value, ranges: locked.value }),
          version: version.value,
        },
      };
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
  const manifest = createManifestDeclarations({ developmentManifest, lock: source.value.lock });
  if (manifest.outcome === "failed") {
    return manifest;
  }
  const { declared, version } = manifest.value;
  const bundled = await bundleInStage({
    ports: request.context,
    packageRoot: request.context.packageRoot,
    entryPoints: source.value.plan.entryPoints,
    external: externalPackagesOf({ packages: declared }),
  });
  if (bundled.outcome === "failed") {
    return bundled;
  }
  const bundle = checkBundle({
    entryPoints: source.value.plan.entryPoints,
    declared,
    bundle: bundled.value,
  });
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
    version,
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
