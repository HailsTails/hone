import type { ProcessPort } from "../../../src/application/ports/host/process-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import type { CommandRunPort } from "../../install-proof/install-proof-ports.ts";
import { buildPackage, type PackageBuildPorts } from "../building/package-build.ts";
import type { PackagePackerPort, PackedPackage } from "./package-packer-port.ts";
import { createPackagePacker } from "./package-packer.ts";
import { createPackedBuildsComparison } from "./packed-builds-comparison.ts";

export type PackageCommandRequest = PackageBuildPorts & {
  readonly process: ProcessPort;
  readonly commands: CommandRunPort;
  readonly moduleUrl: string;
};

type Done<Value> = Result<Value, string>;

type CommandPorts = { readonly ports: PackageBuildPorts; readonly commands: CommandRunPort };

const FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT = 3;

const BUILD_FOLDER = "dist";

const ARTEFACTS_FOLDER = "artefacts";

const DETERMINISM_PREFIX = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}-package-determinism-`;

const FIRST_BUILD = "first";

const SECOND_BUILD = "second";

const PACKED_BUILD_FOLDER = "package-build";

const PACKED_TARBALL_FOLDER = "package-tarball";

const packageRootOf = (request: PackageCommandRequest): Done<string> => {
  const script = request.path.fromFileUrl({ url: request.moduleUrl });
  return script.outcome === "failed"
    ? { outcome: "failed", error: `FAIL: locate the package root: ${script.error.detail}` }
    : {
        outcome: "ok",
        value: Array.from({ length: FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT + 1 }).reduce<string>(
          (path) => request.path.directoryOf({ path }),
          script.value,
        ),
      };
};

const finished = (request: {
  readonly process: ProcessPort;
  readonly outcome: Done<string>;
}): void => {
  request.process.writeOut({
    text: `${request.outcome.outcome === "failed" ? request.outcome.error : request.outcome.value}\n`,
  });
  request.process.exitWith({ code: request.outcome.outcome === "failed" ? 1 : 0 });
};

const createPacker = (request: CommandPorts): PackagePackerPort =>
  createPackagePacker({
    path: request.ports.path,
    scratch: request.ports.scratch,
    commands: request.commands,
    build: {
      run: ({ packageRoot, outputRoot }) =>
        buildPackage({ ports: request.ports, packageRoot, outputRoot }),
    },
  });

const buildOutcome = async (request: PackageCommandRequest): Promise<Done<string>> => {
  const packageRoot = packageRootOf(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const outputRoot = request.path.join({ segments: [packageRoot.value, BUILD_FOLDER] });
  const built = await buildPackage({
    ports: request,
    packageRoot: packageRoot.value,
    outputRoot,
  });
  return built.outcome === "failed"
    ? built
    : {
        outcome: "ok",
        value: `build package: wrote ${built.value.files.length} files to ${built.value.outputRoot}`,
      };
};

const packOutcome = async (request: PackageCommandRequest): Promise<Done<string>> => {
  const packageRoot = packageRootOf(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const packDestination = request.path.join({ segments: [packageRoot.value, ARTEFACTS_FOLDER] });
  const cleared = request.scratch.removeTree({ path: packDestination });
  if (cleared.outcome === "failed") {
    return { outcome: "failed", error: `FAIL: clear ${packDestination}: ${cleared.error.detail}` };
  }
  const packer = createPacker({ ports: request, commands: request.commands });
  const packed = await packer.pack({
    packageRoot: packageRoot.value,
    outputRoot: request.path.join({ segments: [packageRoot.value, BUILD_FOLDER] }),
    packDestination,
  });
  return packed.outcome === "failed"
    ? packed
    : { outcome: "ok", value: `pack package: wrote ${packed.value.tarball}` };
};

const packedBuildIn = (
  request: CommandPorts & {
    readonly packageRoot: string;
    readonly root: string;
  },
): Promise<Done<PackedPackage>> => {
  const packer = createPacker(request);
  return packer.pack({
    packageRoot: request.packageRoot,
    outputRoot: request.ports.path.join({ segments: [request.root, "package"] }),
    packDestination: request.ports.path.join({ segments: [request.root, "tarball"] }),
  });
};

const determinismIn = async (
  request: CommandPorts & {
    readonly packageRoot: string;
    readonly temporaryRoot: string;
  },
): Promise<Done<string>> => {
  const first = await packedBuildIn({
    ...request,
    root: request.ports.path.join({ segments: [request.temporaryRoot, FIRST_BUILD] }),
  });
  if (first.outcome === "failed") {
    return first;
  }
  const second = await packedBuildIn({
    ...request,
    root: request.ports.path.join({ segments: [request.temporaryRoot, SECOND_BUILD] }),
  });
  const comparison = createPackedBuildsComparison(request.ports);
  return second.outcome === "failed"
    ? second
    : comparison.run({ first: first.value, second: second.value });
};

const determinismOutcome = async (request: PackageCommandRequest): Promise<Done<string>> => {
  const packageRoot = packageRootOf(request);
  if (packageRoot.outcome === "failed") {
    return packageRoot;
  }
  const temporaryRoot = request.scratch.createTemporaryDirectory({ prefix: DETERMINISM_PREFIX });
  if (temporaryRoot.outcome === "failed") {
    return {
      outcome: "failed",
      error: `FAIL: create a temporary root: ${temporaryRoot.error.detail}`,
    };
  }
  const compared = await determinismIn({
    ports: request,
    commands: request.commands,
    packageRoot: packageRoot.value,
    temporaryRoot: temporaryRoot.value,
  });
  const removed = request.scratch.removeTree({ path: temporaryRoot.value });
  return compared.outcome === "ok" && removed.outcome === "failed"
    ? { outcome: "failed", error: `FAIL: remove ${temporaryRoot.value}: ${removed.error.detail}` }
    : compared;
};

export const runBuildPackage = (request: PackageCommandRequest): Promise<void> =>
  buildOutcome(request).then((outcome) => finished({ process: request.process, outcome }));

export const runPackPackage = (request: PackageCommandRequest): Promise<void> =>
  packOutcome(request).then((outcome) => finished({ process: request.process, outcome }));

export const runPackageDeterminism = (request: PackageCommandRequest): Promise<void> =>
  determinismOutcome(request).then((outcome) => finished({ process: request.process, outcome }));

export type TarballPackerPort = {
  readonly pack: (request: {
    readonly packageRoot: string;
    readonly workRoot: string;
  }) => Promise<Done<string>>;
};

export const createTarballPacker = (options: CommandPorts): TarballPackerPort => ({
  pack: async (request) => {
    const packer = createPacker(options);
    const packed = await packer.pack({
      packageRoot: request.packageRoot,
      outputRoot: options.ports.path.join({ segments: [request.workRoot, PACKED_BUILD_FOLDER] }),
      packDestination: options.ports.path.join({
        segments: [request.workRoot, PACKED_TARBALL_FOLDER],
      }),
    });
    return packed.outcome === "failed" ? packed : { outcome: "ok", value: packed.value.tarball };
  },
});
