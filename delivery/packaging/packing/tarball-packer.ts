import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { PackagePackerPort } from "./package-packer-port.ts";
import type { TarballPackerPort } from "./tarball-packer-port.ts";

const PACKED_BUILD_FOLDER = "package-build";

const PACKED_TARBALL_FOLDER = "package-tarball";

export const createTarballPacker = (ports: {
  readonly path: PathPort;
  readonly packer: PackagePackerPort;
}): TarballPackerPort => ({
  pack: async (request) => {
    const packed = await ports.packer.pack({
      packageRoot: request.packageRoot,
      outputRoot: ports.path.join({ segments: [request.workRoot, PACKED_BUILD_FOLDER] }),
      packDestination: ports.path.join({ segments: [request.workRoot, PACKED_TARBALL_FOLDER] }),
    });
    return packed.outcome === "failed" ? packed : { outcome: "ok", value: packed.value.tarball };
  },
});
