import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { AbsolutePath } from "../../../src/domain/repository/absolute-path-types.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import type { CatalogueClausesPort } from "../catalogue-pages/catalogue-clauses-port.ts";
import { createCataloguePages } from "../catalogue-pages/catalogue-pages.ts";
import { mapLockFaultToText } from "../packaging-failure-text.ts";
import { readLockedDependencies } from "../published-manifest/pnpm-lock.ts";
import {
  type DependencyPins,
  mapManifestToDependencyPins,
  packageVersionOf,
  peerKindsOf,
  peerNamesOf,
  publishManifestOf,
} from "../published-manifest/published-manifest.ts";
import {
  type DeclarationPort,
  declarationFilesOf,
  PUBLIC_TYPE_ENTRIES,
  typedExportOf,
} from "../type-declarations/package-declarations.ts";
import {
  type Built,
  createBuildFailure,
  createBuiltList,
  mapProblemsToBuilt,
  readBuildText,
} from "./build-result.ts";
import type { Bundle } from "./esbuild-bundler-port.ts";
import { listDeadLinks, mapPinsToLockProblems, versionMentionsOf } from "./package-guards.ts";
import {
  type BuiltPackage,
  type OutputFile,
  type PackageOutputPorts,
  writePackageOutput,
} from "./package-output.ts";
import { documentAuthorOf, type PackagePlan, SHIPPED_NODE_RANGE } from "./package-plan.ts";
import {
  createSourceFilePath,
  readPackagePlan,
  type ShippedSourcesPorts,
} from "./shipped-sources.ts";
import { createStagedBundle, type StagedBundlePorts } from "./staged-bundle.ts";

type CatalogueSources = {
  readonly engineBindings: EngineBindingsRepository;
  readonly clauses: CatalogueClausesPort;
};

export type PublishedPackagePorts = ShippedSourcesPorts &
  StagedBundlePorts &
  PackageOutputPorts & {
    readonly readManifest: FileTextPort["read"];
    readonly readLock: FileTextPort["read"];
    readonly readShippedFile: FileTextPort["read"];
    readonly declarations: DeclarationPort;
    readonly createCatalogueSources: (request: { readonly root: AbsolutePath }) => CatalogueSources;
  };

type BuildContext = PublishedPackagePorts & {
  readonly packageRoot: string;
  readonly outputRoot: string;
};

const MANIFEST = "package.json";

const INSTALL_LOCK: readonly string[] = ["pnpm-lock.yaml"];

const PACKAGE_FILE_STEM = packageFileStemOf({ packageName: TOOL_IDENTITY.packageName });

type Declared = { readonly peers: readonly string[]; readonly pins: DependencyPins };

const declaredPackagesOf = (request: Declared): readonly string[] => [
  ...request.peers,
  ...Object.keys(request.pins),
];

const mapPinsToLockedPins = (request: {
  readonly context: BuildContext;
  readonly pins: DependencyPins;
}): Built<DependencyPins> => {
  const lockPath = createSourceFilePath({ context: request.context, path: INSTALL_LOCK.join("/") });
  const lockText = readBuildText({ read: request.context.readLock, path: lockPath });
  if (lockText.outcome === "failed") {
    return lockText;
  }
  const locked = readLockedDependencies({
    lockText: lockText.value,
    dependencies: Object.keys(request.pins),
  });
  if (locked.outcome === "failed") {
    return createBuildFailure({
      label: `read ${lockPath}`,
      detail: mapLockFaultToText({ failure: locked.error }),
    });
  }
  const checked = mapProblemsToBuilt({
    label: `the root dependency pins are not the versions ${INSTALL_LOCK.join("/")} locks`,
    problems: mapPinsToLockProblems({ pins: request.pins, locked: locked.value }),
  });
  return checked.outcome === "failed" ? checked : { outcome: "ok", value: request.pins };
};

const copiedFilesOf = (request: {
  readonly context: BuildContext;
  readonly plan: PackagePlan;
}): Built<readonly OutputFile[]> =>
  createBuiltList({
    results: request.plan.copied.map((path) => {
      const text = readBuildText({
        read: request.context.readShippedFile,
        path: createSourceFilePath({ context: request.context, path }),
      });
      return text.outcome === "failed"
        ? text
        : { outcome: "ok", value: { path, text: text.value } };
    }),
  });

const topLevelNames = (request: { readonly files: readonly OutputFile[] }): readonly string[] =>
  [...new Set(request.files.map((file) => file.path.split("/")[0]))].sort();

const contentFilesOf = (request: {
  readonly context: BuildContext;
  readonly plan: PackagePlan;
  readonly bundle: Bundle;
}): Built<readonly OutputFile[]> => {
  const copied = copiedFilesOf(request);
  if (copied.outcome === "failed") {
    return copied;
  }
  const sourceRoot = request.context.path.resolve({ path: request.context.packageRoot });
  if (sourceRoot.outcome === "failed") {
    return createBuildFailure({ label: "resolve the package root", detail: sourceRoot.error.path });
  }
  const sources = request.context.createCatalogueSources({ root: sourceRoot.value });
  const pages = createCataloguePages({
    files: copied.value,
    engineBindings: sources.engineBindings,
    clauses: sources.clauses,
    path: request.context.path,
  });
  if (pages.outcome === "failed") {
    return createBuildFailure({ label: "render the catalogue pages", detail: pages.error });
  }
  return {
    outcome: "ok",
    value: [
      ...request.bundle.outputs.map(({ path, text }) => ({ path, text })),
      ...copied.value,
      ...pages.value,
      ...request.plan.pieces,
    ],
  };
};

const withManifest = (request: {
  readonly plan: PackagePlan;
  readonly developmentManifest: string;
  readonly files: readonly OutputFile[];
}): Built<readonly OutputFile[]> => {
  const manifest = publishManifestOf({
    developmentManifest: request.developmentManifest,
    identity: TOOL_IDENTITY,
    command: request.plan.command,
    files: topLevelNames({ files: request.files }),
    exported: request.plan.exported,
    typed: PUBLIC_TYPE_ENTRIES.map((entry) => typedExportOf({ entry })),
    nodeRange: SHIPPED_NODE_RANGE,
  });
  return manifest.outcome === "failed"
    ? createBuildFailure({ label: "publish manifest", detail: manifest.error.detail })
    : { outcome: "ok", value: [{ path: MANIFEST, text: manifest.value }, ...request.files] };
};

const createLinkedFiles = (request: {
  readonly files: readonly OutputFile[];
  readonly version: string;
}): Built<readonly OutputFile[]> => {
  const linked = mapProblemsToBuilt({
    label: "a shipped page links to a file the package does not ship",
    problems: listDeadLinks({
      pages: request.files,
      paths: request.files.map((file) => file.path),
    }),
  });
  if (linked.outcome === "failed") {
    return linked;
  }
  const versioned = mapProblemsToBuilt({
    label: "a shipped page names a Hone version, which goes stale on the next release",
    problems: versionMentionsOf({
      files: request.files.filter((file) => documentAuthorOf(file) === "maintainer"),
      tarballStem: PACKAGE_FILE_STEM,
      version: request.version,
    }),
  });
  return versioned.outcome === "failed" ? versioned : { outcome: "ok", value: request.files };
};

const publishedDeclarationsIn = (request: {
  readonly context: BuildContext;
  readonly developmentManifest: string;
}): Promise<Built<readonly OutputFile[]>> => {
  const peers = peerKindsOf({ developmentManifest: request.developmentManifest });
  return peers.outcome === "failed"
    ? Promise.resolve(createBuildFailure({ label: MANIFEST, detail: peers.error.detail }))
    : declarationFilesOf({
        port: request.context.declarations,
        sourceRoot: request.context.packageRoot,
        entries: PUBLIC_TYPE_ENTRIES,
        requiredPeers: Object.keys(peers.value).filter((peer) => peers.value[peer] === "required"),
      });
};

const packageFilesOf = async (request: {
  readonly context: BuildContext;
}): Promise<Built<readonly OutputFile[]>> => {
  const plan = readPackagePlan(request);
  if (plan.outcome === "failed") {
    return plan;
  }
  const developmentManifest = readBuildText({
    read: request.context.readManifest,
    path: createSourceFilePath({ context: request.context, path: MANIFEST }),
  });
  if (developmentManifest.outcome === "failed") {
    return developmentManifest;
  }
  const peers = peerNamesOf({ developmentManifest: developmentManifest.value });
  if (peers.outcome === "failed") {
    return createBuildFailure({ label: MANIFEST, detail: peers.error.detail });
  }
  const pins = mapManifestToDependencyPins({ developmentManifest: developmentManifest.value });
  if (pins.outcome === "failed") {
    return createBuildFailure({ label: MANIFEST, detail: pins.error.detail });
  }
  const locked = mapPinsToLockedPins({ context: request.context, pins: pins.value });
  if (locked.outcome === "failed") {
    return locked;
  }
  const version = packageVersionOf({ developmentManifest: developmentManifest.value });
  if (version.outcome === "failed") {
    return createBuildFailure({ label: MANIFEST, detail: version.error.detail });
  }
  const bundle = await createStagedBundle({
    context: request.context,
    plan: plan.value,
    declared: declaredPackagesOf({ peers: peers.value, pins: locked.value }),
  });
  if (bundle.outcome === "failed") {
    return bundle;
  }
  const files = contentFilesOf({
    context: request.context,
    plan: plan.value,
    bundle: bundle.value,
  });
  if (files.outcome === "failed") {
    return files;
  }
  const declarations = await publishedDeclarationsIn({
    context: request.context,
    developmentManifest: developmentManifest.value,
  });
  if (declarations.outcome === "failed") {
    return declarations;
  }
  const manifested = withManifest({
    plan: plan.value,
    developmentManifest: developmentManifest.value,
    files: [...files.value, ...declarations.value],
  });
  return manifested.outcome === "failed"
    ? manifested
    : createLinkedFiles({ files: manifested.value, version: version.value });
};

export const writePublishedPackage = async (request: {
  readonly ports: PublishedPackagePorts;
  readonly packageRoot: string;
  readonly outputRoot: string;
}): Promise<Built<BuiltPackage>> => {
  const context: BuildContext = {
    ...request.ports,
    packageRoot: request.packageRoot,
    outputRoot: request.outputRoot,
  };
  const files = await packageFilesOf({ context });
  return files.outcome === "failed" ? files : writePackageOutput({ context, files: files.value });
};
