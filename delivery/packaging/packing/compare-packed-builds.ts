import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { BuiltPackage } from "../building/package-build.ts";
import type { PackedPackage } from "./package-packer-port.ts";

type ComparePorts = {
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly scratch: Pick<ScratchFilesPort, "digestOf">;
};

type PackedBuilds = { readonly first: PackedPackage; readonly second: PackedPackage };

export type PackedBuildsComparison = (request: PackedBuilds) => Result<string, string>;

const builtText = (request: {
  readonly ports: ComparePorts;
  readonly built: BuiltPackage;
  readonly file: string;
}): string | undefined => {
  const read = request.ports.fileText.read({
    path: request.ports.path.join({
      segments: [request.built.outputRoot, ...request.file.split("/")],
    }),
  });
  return read.outcome === "ok" ? read.value : undefined;
};

const sameInBoth = (request: {
  readonly ports: ComparePorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
  readonly file: string;
}): "same" | "different" => {
  const first = builtText({ ports: request.ports, built: request.first, file: request.file });
  return first !== undefined &&
    first === builtText({ ports: request.ports, built: request.second, file: request.file })
    ? "same"
    : "different";
};

const differingFiles = (request: {
  readonly ports: ComparePorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
}): readonly string[] =>
  [...new Set([...request.first.files, ...request.second.files])]
    .sort()
    .filter((file) => sameInBoth({ ...request, file }) === "different");

const tarballDigest = (request: {
  readonly ports: ComparePorts;
  readonly tarball: string;
}): string | undefined => {
  const digest = request.ports.scratch.digestOf({ path: request.tarball });
  return digest.outcome === "ok" ? digest.value : undefined;
};

export const comparePackedBuilds = (
  request: PackedBuilds & { readonly ports: ComparePorts },
): Result<string, string> => {
  const differing = differingFiles({
    ports: request.ports,
    first: request.first.built,
    second: request.second.built,
  });
  if (differing.length > 0) {
    return {
      outcome: "failed",
      error: `FAIL: package determinism: two builds differ in ${differing.join(", ")}`,
    };
  }
  const firstDigest = tarballDigest({ ports: request.ports, tarball: request.first.tarball });
  return firstDigest !== undefined &&
    firstDigest === tarballDigest({ ports: request.ports, tarball: request.second.tarball })
    ? {
        outcome: "ok",
        value: `package determinism: pass, ${request.first.built.files.length} files and the packed tarball byte-identical across two builds`,
      }
    : {
        outcome: "failed",
        error: "FAIL: package determinism: the two builds' packed tarballs differ",
      };
};
