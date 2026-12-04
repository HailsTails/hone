import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { everyOk } from "../../../src/domain/settings/every-ok.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { CHANGELOG_FILE } from "../../release/changelog.ts";
import { createPackageFailure } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import { type PackagePlan, packagePlanOf, piecePathsIn } from "./package-plan.ts";

export type PackageSource = {
  readonly plan: PackagePlan;
  readonly developmentManifest: string;
  readonly lock: PackageFile;
  readonly copied: readonly PackageFile[];
};

type SourcePorts = {
  readonly path: Pick<PathPort, "join">;
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly scratch: Pick<ScratchFilesPort, "listTree">;
};

type SourceRequest = { readonly ports: SourcePorts; readonly packageRoot: string };

type Read<Value> = Result<Value, string>;

export const MANIFEST_PATH = "package.json";

export const INSTALL_LOCK_PATH = "pnpm-lock.yaml";

const SOURCE_FOLDERS: readonly string[] = ["src", "rules", "methods", "docs"];

const ROOT_FILES: readonly string[] = [
  "README.md",
  "ADOPTING.md",
  "MIGRATING.md",
  CHANGELOG_FILE,
  "LICENSE",
];

const mapToRepositoryForm = (request: { readonly path: string }): string =>
  request.path.replaceAll("\\", "/");

const locateSourceFile = (request: SourceRequest & { readonly path: string }): string =>
  request.ports.path.join({ segments: [request.packageRoot, ...request.path.split("/")] });

const readSourceFile = (request: SourceRequest & { readonly path: string }): Read<PackageFile> => {
  const location = locateSourceFile(request);
  const read = request.ports.fileText.read({ path: location });
  return read.outcome === "failed"
    ? createPackageFailure({ label: `read ${location}`, detail: read.error.detail })
    : { outcome: "ok", value: { path: request.path, text: read.value } };
};

const listFilesUnder = (
  request: SourceRequest & { readonly folder: string },
): Read<readonly string[]> => {
  const listed = request.ports.scratch.listTree({
    path: request.ports.path.join({ segments: [request.packageRoot, request.folder] }),
  });
  if (listed.outcome === "failed") {
    return createPackageFailure({ label: `list ${request.folder}`, detail: listed.error.detail });
  }
  return {
    outcome: "ok",
    value: listed.value
      .filter((entry) => entry.entryKind === "file")
      .map((entry) => `${request.folder}/${mapToRepositoryForm({ path: entry.path })}`),
  };
};

const listPresentRootFiles = (request: SourceRequest): readonly string[] =>
  ROOT_FILES.filter(
    (name) =>
      request.ports.fileText.exists({
        path: request.ports.path.join({ segments: [request.packageRoot, name] }),
      }) === "present",
  );

const listSourcePaths = (request: SourceRequest): Read<readonly string[]> => {
  const listed = everyOk({
    entries: SOURCE_FOLDERS,
    resolve: (folder) => listFilesUnder({ ...request, folder }),
  });
  return listed.outcome === "failed"
    ? listed
    : { outcome: "ok", value: [...listPresentRootFiles(request), ...listed.value.flat()] };
};

const readSourceFiles = (
  request: SourceRequest & { readonly paths: readonly string[] },
): Read<readonly PackageFile[]> =>
  everyOk({ entries: request.paths, resolve: (path) => readSourceFile({ ...request, path }) });

const planPackage = (request: SourceRequest): Read<PackagePlan> => {
  const sourcePaths = listSourcePaths(request);
  if (sourcePaths.outcome === "failed") {
    return sourcePaths;
  }
  const pieces = readSourceFiles({
    ...request,
    paths: piecePathsIn({ sourcePaths: sourcePaths.value }),
  });
  if (pieces.outcome === "failed") {
    return pieces;
  }
  const plan = packagePlanOf({ sourcePaths: sourcePaths.value, pieces: pieces.value });
  return plan.outcome === "failed"
    ? createPackageFailure({ label: `plan ${plan.error.path}`, detail: plan.error.detail })
    : plan;
};

export const readPackageSource = (request: SourceRequest): Read<PackageSource> => {
  const plan = planPackage(request);
  if (plan.outcome === "failed") {
    return plan;
  }
  const manifest = readSourceFile({ ...request, path: MANIFEST_PATH });
  if (manifest.outcome === "failed") {
    return manifest;
  }
  const lockText = readSourceFile({ ...request, path: INSTALL_LOCK_PATH });
  if (lockText.outcome === "failed") {
    return lockText;
  }
  const copied = readSourceFiles({ ...request, paths: plan.value.copied });
  return copied.outcome === "failed"
    ? copied
    : {
        outcome: "ok",
        value: {
          plan: plan.value,
          developmentManifest: manifest.value.text,
          lock: {
            path: locateSourceFile({ ...request, path: INSTALL_LOCK_PATH }),
            text: lockText.value.text,
          },
          copied: copied.value,
        },
      };
};
