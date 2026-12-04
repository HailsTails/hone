import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import { everyOk } from "../../../src/domain/settings/every-ok.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { Bundle, BundlerPort } from "./esbuild-bundler-port.ts";
import { createPackageFailure } from "./package-failure.ts";
import { SHIPPED_NODE_TARGET } from "./package-plan.ts";
import { MANIFEST_PATH } from "./read-package-source.ts";
import { mapCopiedEntryToDisposition } from "./staged-entry.ts";

type StagePorts = {
  readonly path: Pick<PathPort, "join">;
  readonly fileText: Pick<FileTextPort, "read" | "write">;
  readonly scratch: Pick<ScratchFilesPort, "createTemporaryDirectory" | "copyTree" | "removeTree">;
  readonly bundler: BundlerPort;
};

type StageRequest = {
  readonly ports: StagePorts;
  readonly packageRoot: string;
  readonly sourceRoot: string;
};

type Staged<Value> = Result<Value, string>;

const BUNDLED_SOURCE_FOLDERS: readonly string[] = ["src", "rules"];

const BUNDLED_SOURCE_FILES: readonly string[] = [
  MANIFEST_PATH,
  "tsconfig.json",
  "tsconfig.base.json",
];

const STAGE_PREFIX = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}-package-stage-`;

const STAGED_SOURCE = "source";

const stageTree = (request: StageRequest & { readonly folder: string }): Staged<null> => {
  const from = request.ports.path.join({ segments: [request.packageRoot, request.folder] });
  const copied = request.ports.scratch.copyTree({
    from,
    to: request.ports.path.join({ segments: [request.sourceRoot, request.folder] }),
    disposition: mapCopiedEntryToDisposition,
  });
  return copied.outcome === "failed"
    ? createPackageFailure({ label: `stage ${from}`, detail: copied.error.detail })
    : copied;
};

const stageFile = (request: StageRequest & { readonly name: string }): Staged<null> => {
  const from = request.ports.path.join({ segments: [request.packageRoot, request.name] });
  const text = request.ports.fileText.read({ path: from });
  if (text.outcome === "failed") {
    return createPackageFailure({ label: `read ${from}`, detail: text.error.detail });
  }
  const written = request.ports.fileText.write({
    path: request.ports.path.join({ segments: [request.sourceRoot, request.name] }),
    text: text.value,
  });
  return written.outcome === "failed"
    ? createPackageFailure({ label: `stage ${request.name}`, detail: written.error.detail })
    : { outcome: "ok", value: null };
};

const stageSource = (request: StageRequest): Staged<readonly null[]> => {
  const trees = everyOk({
    entries: BUNDLED_SOURCE_FOLDERS,
    resolve: (folder) => stageTree({ ...request, folder }),
  });
  return trees.outcome === "failed"
    ? trees
    : everyOk({
        entries: BUNDLED_SOURCE_FILES,
        resolve: (name) => stageFile({ ...request, name }),
      });
};

const bundleStagedSource = async (
  request: StageRequest & {
    readonly entryPoints: readonly string[];
    readonly external: readonly string[];
  },
): Promise<Staged<Bundle>> => {
  const staged = stageSource(request);
  if (staged.outcome === "failed") {
    return staged;
  }
  const bundle = await request.ports.bundler.bundle({
    sourceRoot: request.sourceRoot,
    entryPoints: request.entryPoints,
    external: request.external,
    target: SHIPPED_NODE_TARGET,
  });
  return bundle.outcome === "failed"
    ? createPackageFailure({ label: "bundle", detail: bundle.error.detail })
    : bundle;
};

export const bundleInStage = async (request: {
  readonly ports: StagePorts;
  readonly packageRoot: string;
  readonly entryPoints: readonly string[];
  readonly external: readonly string[];
}): Promise<Staged<Bundle>> => {
  const stage = request.ports.scratch.createTemporaryDirectory({ prefix: STAGE_PREFIX });
  if (stage.outcome === "failed") {
    return createPackageFailure({ label: "create the bundling stage", detail: stage.error.detail });
  }
  const bundled = await bundleStagedSource({
    ...request,
    sourceRoot: request.ports.path.join({ segments: [stage.value, STAGED_SOURCE] }),
  });
  const removed = request.ports.scratch.removeTree({ path: stage.value });
  return bundled.outcome === "ok" && removed.outcome === "failed"
    ? createPackageFailure({ label: `remove ${stage.value}`, detail: removed.error.detail })
    : bundled;
};
