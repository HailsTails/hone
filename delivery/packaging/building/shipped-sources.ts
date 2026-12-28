import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { CHANGELOG_FILE } from "../../release/changelog.ts";
import {
  type Built,
  createBuiltList,
  createFileStepFailure,
  readBuildText,
} from "./build-result.ts";
import {
  type PackagePlan,
  type PieceText,
  createPackagePlan,
  findPiecePaths,
} from "./package-plan.ts";

export type ShippedSourcesPorts = {
  readonly path: PathPort;
  readonly listSourceFolder: ScratchFilesPort["listTree"];
  readonly findRootFile: FileTextPort["exists"];
  readonly readPiece: FileTextPort["read"];
};

type PackageRoot = { readonly path: PathPort; readonly packageRoot: string };

type SourcesContext = ShippedSourcesPorts & PackageRoot;

const SOURCE_FOLDERS: readonly string[] = ["src", "rules", "methods", "docs"];

const ROOT_FILES: readonly string[] = [
  "README.md",
  "ADOPTING.md",
  "MIGRATING.md",
  CHANGELOG_FILE,
  "LICENSE",
];

export const createSourceFilePath = (request: {
  readonly context: PackageRoot;
  readonly path: string;
}): string =>
  request.context.path.join({
    segments: [request.context.packageRoot, ...request.path.split("/")],
  });

const listSourceFiles = (request: {
  readonly context: SourcesContext;
  readonly folder: string;
}): Built<readonly string[]> => {
  const listed = request.context.listSourceFolder({
    path: request.context.path.join({ segments: [request.context.packageRoot, request.folder] }),
  });
  if (listed.outcome === "failed") {
    return createFileStepFailure({
      step: "list",
      path: request.folder,
      detail: listed.error.detail,
    });
  }
  return {
    outcome: "ok",
    value: listed.value
      .filter((entry) => entry.entryKind === "file")
      .map((entry) => `${request.folder}/${entry.path.replaceAll("\\", "/")}`),
  };
};

const listPresentRootFiles = (request: { readonly context: SourcesContext }): readonly string[] =>
  ROOT_FILES.filter(
    (name) =>
      request.context.findRootFile({
        path: request.context.path.join({ segments: [request.context.packageRoot, name] }),
      }) === "present",
  );

const listSourcePaths = (request: {
  readonly context: SourcesContext;
}): Built<readonly string[]> => {
  const listed = createBuiltList({
    results: SOURCE_FOLDERS.map((folder) => listSourceFiles({ context: request.context, folder })),
  });
  return listed.outcome === "failed"
    ? listed
    : { outcome: "ok", value: [...listPresentRootFiles(request), ...listed.value.flat()] };
};

const readPieceTexts = (request: {
  readonly context: SourcesContext;
  readonly sourcePaths: readonly string[];
}): Built<readonly PieceText[]> =>
  createBuiltList({
    results: findPiecePaths({ sourcePaths: request.sourcePaths }).map((path): Built<PieceText> => {
      const text = readBuildText({
        read: request.context.readPiece,
        path: createSourceFilePath({ context: request.context, path }),
      });
      return text.outcome === "failed"
        ? text
        : { outcome: "ok", value: { path, text: text.value } };
    }),
  });

export const readPackagePlan = (request: {
  readonly context: SourcesContext;
}): Built<PackagePlan> => {
  const sourcePaths = listSourcePaths(request);
  if (sourcePaths.outcome === "failed") {
    return sourcePaths;
  }
  const pieces = readPieceTexts({ context: request.context, sourcePaths: sourcePaths.value });
  if (pieces.outcome === "failed") {
    return pieces;
  }
  const plan = createPackagePlan({ sourcePaths: sourcePaths.value, pieces: pieces.value });
  return plan.outcome === "failed" ? { outcome: "failed", error: plan.error } : plan;
};
