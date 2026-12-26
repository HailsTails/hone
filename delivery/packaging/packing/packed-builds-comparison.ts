import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { BuiltPackage } from "../building/package-build.ts";
import type { PackedBuildsComparisonPort } from "./packed-builds-comparison-port.ts";
import type { ComparisonFailure } from "./packing-failure.ts";

type ComparisonPorts = {
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly scratch: Pick<ScratchFilesPort, "digestOf">;
};

type FileComparison =
  | { readonly kind: "same" }
  | { readonly kind: "different" }
  | { readonly kind: "unread"; readonly failure: BuiltFileUnread };

type BuiltFileUnread = Extract<ComparisonFailure, { readonly kind: "built-file-unread" }>;

const readBuiltText = (request: {
  readonly ports: ComparisonPorts;
  readonly built: BuiltPackage;
  readonly file: string;
}): Result<string, BuiltFileUnread> => {
  const read = request.ports.fileText.read({
    path: request.ports.path.join({
      segments: [request.built.outputRoot, ...request.file.split("/")],
    }),
  });
  return read.outcome === "ok"
    ? read
    : { outcome: "failed", error: { kind: "built-file-unread", failure: read.error } };
};

const compareFile = (request: {
  readonly ports: ComparisonPorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
  readonly file: string;
}): FileComparison => {
  if (!request.first.files.includes(request.file) || !request.second.files.includes(request.file)) {
    return { kind: "different" };
  }
  const first = readBuiltText({ ports: request.ports, built: request.first, file: request.file });
  if (first.outcome === "failed") {
    return { kind: "unread", failure: first.error };
  }
  const second = readBuiltText({ ports: request.ports, built: request.second, file: request.file });
  if (second.outcome === "failed") {
    return { kind: "unread", failure: second.error };
  }
  return first.value === second.value ? { kind: "same" } : { kind: "different" };
};

const findDifferingFiles = (request: {
  readonly ports: ComparisonPorts;
  readonly first: BuiltPackage;
  readonly second: BuiltPackage;
}): Result<readonly string[], BuiltFileUnread> =>
  [...new Set([...request.first.files, ...request.second.files])]
    .sort()
    .reduce<Result<readonly string[], BuiltFileUnread>>(
      (sofar, file) => {
        if (sofar.outcome === "failed") {
          return sofar;
        }
        const compared = compareFile({ ...request, file });
        switch (compared.kind) {
          case "same":
            return sofar;
          case "different":
            return { outcome: "ok", value: [...sofar.value, file] };
          case "unread":
            return { outcome: "failed", error: compared.failure };
        }
      },
      { outcome: "ok", value: [] },
    );

const readTarballDigest = (request: {
  readonly ports: ComparisonPorts;
  readonly tarball: string;
}): Result<string, ComparisonFailure> => {
  const digest = request.ports.scratch.digestOf({ path: request.tarball });
  return digest.outcome === "ok"
    ? digest
    : {
        outcome: "failed",
        error: {
          kind: "tarball-digest-unread",
          path: request.tarball,
          detail: digest.error.detail,
        },
      };
};

export const createPackedBuildsComparison = (
  ports: ComparisonPorts,
): PackedBuildsComparisonPort => ({
  run: ({ first, second }) => {
    const differing = findDifferingFiles({ ports, first: first.built, second: second.built });
    if (differing.outcome === "failed") {
      return differing;
    }
    if (differing.value.length > 0) {
      return { outcome: "failed", error: { kind: "builds-differ", files: differing.value } };
    }
    const firstDigest = readTarballDigest({ ports, tarball: first.tarball });
    if (firstDigest.outcome === "failed") {
      return firstDigest;
    }
    const secondDigest = readTarballDigest({ ports, tarball: second.tarball });
    if (secondDigest.outcome === "failed") {
      return secondDigest;
    }
    return firstDigest.value === secondDigest.value
      ? {
          outcome: "ok",
          value: `package determinism: pass, ${first.built.files.length} files and the packed tarball byte-identical across two builds`,
        }
      : { outcome: "failed", error: { kind: "tarballs-differ" } };
  },
});
