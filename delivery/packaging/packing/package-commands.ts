import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../../src/application/ports/host/process-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { mapPackageCommandFailureToText } from "../packaging-failure-text.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";
import type { PackagePackerPort, PackedPackage } from "./package-packer-port.ts";
import type { PackedBuildsComparisonPort } from "./packed-builds-comparison-port.ts";
import type { PackageCommandFailure } from "./packing-failure.ts";

type Done<Value> = Result<Value, PackageCommandFailure>;

type PackageCommandRequest = {
  readonly process: ProcessPort;
  readonly path: PathPort;
  readonly moduleUrl: string;
};

const FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT = 3;

export const BUILD_FOLDER = "dist";

export const ARTEFACTS_FOLDER = "artefacts";

const DETERMINISM_PREFIX = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}-package-determinism-`;

const FIRST_BUILD = "first";

const SECOND_BUILD = "second";

const locatePackageRoot = (request: PackageCommandRequest): Done<string> => {
  const script = request.path.fromFileUrl({ url: request.moduleUrl });
  return script.outcome === "failed"
    ? { outcome: "failed", error: { kind: "package-root-unlocated", detail: script.error.detail } }
    : {
        outcome: "ok",
        value: Array.from({ length: FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT + 1 }).reduce<string>(
          (path) => request.path.directoryOf({ path }),
          script.value,
        ),
      };
};

const exitWithOutcome = (request: {
  readonly process: ProcessPort;
  readonly outcome: Done<string>;
}): void => {
  request.process.writeOut({
    text: `${request.outcome.outcome === "failed" ? mapPackageCommandFailureToText({ failure: request.outcome.error }) : request.outcome.value}\n`,
  });
  request.process.exitWith({ code: request.outcome.outcome === "failed" ? 1 : 0 });
};

type BuildRequest = PackageCommandRequest & { readonly build: PackageBuilderPort };

const runBuild = async (request: BuildRequest): Promise<Done<string>> => {
  const packageRoot = locatePackageRoot(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const built = await request.build.run({
    packageRoot: packageRoot.value,
    outputRoot: request.path.join({ segments: [packageRoot.value, BUILD_FOLDER] }),
  });
  return built.outcome === "failed"
    ? { outcome: "failed", error: { kind: "build-failed", failure: built.error } }
    : {
        outcome: "ok",
        value: `build package: wrote ${built.value.files.length} files to ${built.value.outputRoot}`,
      };
};

type PackRequest = PackageCommandRequest & {
  readonly scratch: Pick<ScratchFilesPort, "removeTree">;
  readonly packer: PackagePackerPort;
};

const runPack = async (request: PackRequest): Promise<Done<string>> => {
  const packageRoot = locatePackageRoot(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const packDestination = request.path.join({ segments: [packageRoot.value, ARTEFACTS_FOLDER] });
  const cleared = request.scratch.removeTree({ path: packDestination });
  if (cleared.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "artefacts-uncleared", path: packDestination, detail: cleared.error.detail },
    };
  }
  const packed = await request.packer.pack({
    packageRoot: packageRoot.value,
    outputRoot: request.path.join({ segments: [packageRoot.value, BUILD_FOLDER] }),
    packDestination,
  });
  return packed.outcome === "failed"
    ? packed
    : { outcome: "ok", value: `pack package: wrote ${packed.value.tarball}` };
};

type DeterminismRequest = PackageCommandRequest & {
  readonly scratch: Pick<ScratchFilesPort, "createTemporaryDirectory" | "removeTree">;
  readonly packer: PackagePackerPort;
  readonly compare: PackedBuildsComparisonPort;
};

const packInto = (request: {
  readonly path: PathPort;
  readonly packer: PackagePackerPort;
  readonly packageRoot: string;
  readonly root: string;
}): Promise<Done<PackedPackage>> =>
  request.packer.pack({
    packageRoot: request.packageRoot,
    outputRoot: request.path.join({ segments: [request.root, "package"] }),
    packDestination: request.path.join({ segments: [request.root, "tarball"] }),
  });

const packAndCompare = async (
  request: DeterminismRequest & {
    readonly packageRoot: string;
    readonly temporaryRoot: string;
  },
): Promise<Done<string>> => {
  const first = await packInto({
    ...request,
    root: request.path.join({ segments: [request.temporaryRoot, FIRST_BUILD] }),
  });
  if (first.outcome === "failed") {
    return first;
  }
  const second = await packInto({
    ...request,
    root: request.path.join({ segments: [request.temporaryRoot, SECOND_BUILD] }),
  });
  return second.outcome === "failed"
    ? second
    : request.compare.run({ first: first.value, second: second.value });
};

const checkDeterminism = async (request: DeterminismRequest): Promise<Done<string>> => {
  const packageRoot = locatePackageRoot(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const temporaryRoot = request.scratch.createTemporaryDirectory({ prefix: DETERMINISM_PREFIX });
  if (temporaryRoot.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "temporary-root-uncreatable", detail: temporaryRoot.error.detail },
    };
  }
  const compared = await packAndCompare({
    ...request,
    packageRoot: packageRoot.value,
    temporaryRoot: temporaryRoot.value,
  });
  const removed = request.scratch.removeTree({ path: temporaryRoot.value });
  return compared.outcome === "ok" && removed.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "temporary-root-unremovable",
          path: temporaryRoot.value,
          detail: removed.error.detail,
        },
      }
    : compared;
};

export const runBuildPackage = (request: BuildRequest): Promise<void> =>
  runBuild(request).then((outcome) => exitWithOutcome({ process: request.process, outcome }));

export const runPackPackage = (request: PackRequest): Promise<void> =>
  runPack(request).then((outcome) => exitWithOutcome({ process: request.process, outcome }));

export const runPackageDeterminism = (request: DeterminismRequest): Promise<void> =>
  checkDeterminism(request).then((outcome) =>
    exitWithOutcome({ process: request.process, outcome }),
  );
