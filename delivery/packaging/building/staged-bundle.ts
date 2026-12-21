import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type { CopiedEntry, ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import {
  type Built,
  createBuildFailure,
  createBuiltList,
  mapProblemsToBuilt,
  readBuildText,
} from "./build-result.ts";
import type { Bundle, BundlerPort } from "./esbuild-bundler-port.ts";
import { bundledPackageCodeOf, misplacedEntriesOf, undeclaredImportsOf } from "./package-guards.ts";
import {
  externalPackagesOf,
  type PackagePlan,
  SHIPPED_NODE_TARGET,
  TEST_FOLDERS,
} from "./package-plan.ts";
import { createSourceFilePath } from "./shipped-sources.ts";

export type StagedBundlePorts = {
  readonly path: PathPort;
  readonly readStagedSource: FileTextPort["read"];
  readonly createStage: ScratchFilesPort["createTemporaryDirectory"];
  readonly stageTree: ScratchFilesPort["copyTree"];
  readonly writeStagedSource: FileTextPort["write"];
  readonly removeStage: ScratchFilesPort["removeTree"];
  readonly bundler: BundlerPort;
};

type StageContext = StagedBundlePorts & { readonly packageRoot: string };

type BundleRequest = {
  readonly context: StageContext;
  readonly plan: PackagePlan;
  readonly declared: readonly string[];
};

const BUNDLED_SOURCE_FOLDERS: readonly string[] = ["src", "rules"];

const BUNDLED_SOURCE_FILES: readonly string[] = [
  "package.json",
  "tsconfig.json",
  "tsconfig.base.json",
];

const LEFT_OUT_FOLDERS: ReadonlySet<string> = new Set([...TEST_FOLDERS, "node_modules"]);

const LEFT_OUT_FILE_SUFFIX = ".test.ts";

const STAGE_PREFIX = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}-package-stage-`;

const STAGED_SOURCE = "source";

export const mapEntryToStagedDisposition = (entry: CopiedEntry): EntryDisposition => {
  if (entry.entryKind === "folder") {
    return LEFT_OUT_FOLDERS.has(entry.name) ? "left-out" : "kept";
  }
  return entry.name.endsWith(LEFT_OUT_FILE_SUFFIX) ? "left-out" : "kept";
};

const writeStagedTree = (request: {
  readonly context: StageContext;
  readonly sourceRoot: string;
  readonly folder: string;
}): Built<null> => {
  const from = createSourceFilePath({ context: request.context, path: request.folder });
  const copied = request.context.stageTree({
    from,
    to: request.context.path.join({ segments: [request.sourceRoot, request.folder] }),
    disposition: mapEntryToStagedDisposition,
  });
  return copied.outcome === "failed"
    ? createBuildFailure({ label: `stage ${from}`, detail: copied.error.detail })
    : copied;
};

const writeStagedFile = (request: {
  readonly context: StageContext;
  readonly sourceRoot: string;
  readonly name: string;
}): Built<null> => {
  const text = readBuildText({
    read: request.context.readStagedSource,
    path: createSourceFilePath({ context: request.context, path: request.name }),
  });
  if (text.outcome === "failed") {
    return text;
  }
  const written = request.context.writeStagedSource({
    path: request.context.path.join({ segments: [request.sourceRoot, request.name] }),
    text: text.value,
  });
  return written.outcome === "failed"
    ? createBuildFailure({ label: `stage ${request.name}`, detail: written.error.detail })
    : { outcome: "ok", value: null };
};

const writeBundledSources = (request: {
  readonly context: StageContext;
  readonly sourceRoot: string;
}): Built<readonly null[]> =>
  createBuiltList({
    results: [
      ...BUNDLED_SOURCE_FOLDERS.map((folder) => writeStagedTree({ ...request, folder })),
      ...BUNDLED_SOURCE_FILES.map((name) => writeStagedFile({ ...request, name })),
    ],
  });

const createCheckedBundle = (request: {
  readonly plan: PackagePlan;
  readonly declared: readonly string[];
  readonly bundle: Bundle;
}): Built<Bundle> => {
  const undeclared = mapProblemsToBuilt({
    label:
      "bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency",
    problems: undeclaredImportsOf({ outputs: request.bundle.outputs, declared: request.declared }),
  });
  if (undeclared.outcome === "failed") {
    return undeclared;
  }
  const carried = mapProblemsToBuilt({
    label:
      "bundle: an output carries an installed package's code, which the package imports by name instead",
    problems: bundledPackageCodeOf({ packageRoots: request.bundle.packageRoots }),
  });
  if (carried.outcome === "failed") {
    return carried;
  }
  const misplaced = mapProblemsToBuilt({
    label: "bundle: an entry would not find the install root from its own module",
    problems: misplacedEntriesOf({
      entryPoints: request.plan.entryPoints,
      outputs: request.bundle.outputs,
    }),
  });
  return misplaced.outcome === "failed" ? misplaced : { outcome: "ok", value: request.bundle };
};

const runBundler = (
  request: BundleRequest & { readonly sourceRoot: string },
): Promise<Built<Bundle>> =>
  request.context.bundler
    .bundle({
      sourceRoot: request.sourceRoot,
      entryPoints: request.plan.entryPoints,
      external: externalPackagesOf({ packages: request.declared }),
      target: SHIPPED_NODE_TARGET,
    })
    .then((bundle): Built<Bundle> =>
      bundle.outcome === "failed"
        ? createBuildFailure({ label: "bundle", detail: bundle.error.detail })
        : createCheckedBundle({
            plan: request.plan,
            declared: request.declared,
            bundle: bundle.value,
          }),
    );

const createBundleInStage = (
  request: BundleRequest & { readonly sourceRoot: string },
): Promise<Built<Bundle>> => {
  const staged = writeBundledSources(request);
  return staged.outcome === "failed" ? Promise.resolve(staged) : runBundler(request);
};

export const createStagedBundle = async (request: BundleRequest): Promise<Built<Bundle>> => {
  const stage = request.context.createStage({ prefix: STAGE_PREFIX });
  if (stage.outcome === "failed") {
    return createBuildFailure({ label: "create the bundling stage", detail: stage.error.detail });
  }
  const bundled = await createBundleInStage({
    ...request,
    sourceRoot: request.context.path.join({ segments: [stage.value, STAGED_SOURCE] }),
  });
  const removed = request.context.removeStage({ path: stage.value });
  return bundled.outcome === "ok" && removed.outcome === "failed"
    ? createBuildFailure({ label: `remove ${stage.value}`, detail: removed.error.detail })
    : bundled;
};
