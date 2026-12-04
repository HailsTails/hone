import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { BuiltPackage } from "../building/built-package.ts";
import type { PackedBuildsComparisonPort } from "./packed-builds-comparison-port.ts";

type ComparisonPorts = {
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly scratch: Pick<ScratchFilesPort, "digestOf">;
};

const readBuiltText = (request: {
  readonly ports: ComparisonPorts;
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

const compareFile = (request: {
  readonly ports: ComparisonPorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
  readonly file: string;
}): "same" | "different" => {
  const first = readBuiltText({ ports: request.ports, built: request.first, file: request.file });
  return first !== undefined &&
    first === readBuiltText({ ports: request.ports, built: request.second, file: request.file })
    ? "same"
    : "different";
};

const findDifferingFiles = (request: {
  readonly ports: ComparisonPorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
}): readonly string[] =>
  [...new Set([...request.first.files, ...request.second.files])]
    .sort()
    .filter((file) => compareFile({ ...request, file }) === "different");

const readTarballDigest = (request: {
  readonly ports: ComparisonPorts;
  readonly tarball: string;
}): string | undefined => {
  const digest = request.ports.scratch.digestOf({ path: request.tarball });
  return digest.outcome === "ok" ? digest.value : undefined;
};

export const createPackedBuildsComparison = (
  ports: ComparisonPorts,
): PackedBuildsComparisonPort => ({
  run: ({ first, second }) => {
    const differing = findDifferingFiles({ ports, first: first.built, second: second.built });
    if (differing.length > 0) {
      return {
        outcome: "failed",
        error: `FAIL: package determinism: two builds differ in ${differing.join(", ")}`,
      };
    }
    const firstDigest = readTarballDigest({ ports, tarball: first.tarball });
    return firstDigest !== undefined &&
      firstDigest === readTarballDigest({ ports, tarball: second.tarball })
      ? {
          outcome: "ok",
          value: `package determinism: pass, ${first.built.files.length} files and the packed tarball byte-identical across two builds`,
        }
      : {
          outcome: "failed",
          error: "FAIL: package determinism: the two builds' packed tarballs differ",
        };
  },
});
