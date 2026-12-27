import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { CommandRunPort } from "../../install-proof/command-run-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";
import type { PackagePackerPort } from "./package-packer-port.ts";
import type { PackFailure } from "./packing-failure.ts";

type PackerPorts = {
  readonly path: PathPort;
  readonly scratch: Pick<ScratchFilesPort, "makeDirectory" | "listTree">;
  readonly commands: CommandRunPort;
  readonly build: PackageBuilderPort;
};

type PackRoots = Parameters<PackagePackerPort["pack"]>[0];

const NPM_PACK = ["pack", "--ignore-scripts", "--pack-destination"];

const TARBALL_SUFFIX = ".tgz";

const packOutput = (request: PackerPorts & PackRoots): Result<string, PackFailure> => {
  const destination = request.scratch.makeDirectory({ path: request.packDestination });
  if (destination.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "pack-destination-uncreatable",
        path: request.packDestination,
        detail: destination.error.detail,
      },
    };
  }
  const run = request.commands.run({
    command: "npm",
    arguments: [...NPM_PACK, request.packDestination, request.outputRoot],
    directory: request.packageRoot,
  });
  if (run.outcome === "not-exited" || run.exitCode !== 0) {
    return {
      outcome: "failed",
      error: { kind: "npm-pack-failed", outputRoot: request.outputRoot, run },
    };
  }
  const listed = request.scratch.listTree({ path: request.packDestination });
  const tarballs =
    listed.outcome === "failed"
      ? []
      : listed.value.filter((entry) => entry.name.endsWith(TARBALL_SUFFIX));
  const [tarball] = tarballs;
  return tarballs.length === 1 && tarball !== undefined
    ? {
        outcome: "ok",
        value: request.path.join({ segments: [request.packDestination, tarball.path] }),
      }
    : {
        outcome: "failed",
        error: {
          kind: "tarballs-not-one",
          destination: request.packDestination,
          count: tarballs.length,
        },
      };
};

export const createPackagePacker = (ports: PackerPorts): PackagePackerPort => ({
  pack: async (request) => {
    const built = await ports.build.run({
      packageRoot: request.packageRoot,
      outputRoot: request.outputRoot,
    });
    if (built.outcome === "failed") {
      return { outcome: "failed", error: { kind: "build-failed", failure: built.error } };
    }
    const tarball = packOutput({ ...ports, ...request });
    return tarball.outcome === "failed"
      ? tarball
      : { outcome: "ok", value: { built: built.value, tarball: tarball.value } };
  },
});
