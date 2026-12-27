import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { RecordsOnDisk } from "../../../application/ports/upgrade/version-one-read.ts";
import type { FileUnreadable } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { FilePresence } from "../../../domain/repository/file-presence.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
} from "../../../domain/settings/upgrade/version-one-file-names.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";

const RECORDS_FILE_EXTENSION = ".json";

export type RecordsOnDiskRequest = {
  readonly repoRoot: AbsolutePath;
  readonly exceptionsFile: RepoPath;
  readonly exceptionsFolder: RepoPath;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly directory: Pick<DirectoryPort, "list">;
};

type Tree = { readonly files: readonly RepoPath[]; readonly folders: readonly RepoPath[] };

const NOTHING: Tree = { files: [], folders: [] };

const NO_TREE: Result<Tree, FileUnreadable> = { outcome: "ok", value: NOTHING };

const createUnreadable = (request: {
  readonly path: string;
  readonly detail: string;
}): Result<never, FileUnreadable> => ({
  outcome: "failed",
  error: { kind: "file-unreadable", path: request.path, detail: request.detail },
});

const joinedTrees = (request: { readonly trees: readonly Tree[] }): Tree => ({
  files: request.trees.flatMap(({ files }) => files),
  folders: request.trees.flatMap(({ folders }) => folders),
});

const mapResultsToTrees = (request: {
  readonly results: readonly Result<Tree, FileUnreadable>[];
}): Result<readonly Tree[], FileUnreadable> => {
  const failed = request.results.find((reading) => reading.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: request.results.flatMap((reading) =>
        reading.outcome === "ok" ? [reading.value] : [],
      ),
    }
  );
};

const readEntryTree = (
  request: RecordsOnDiskRequest & { readonly folder: RepoPath; readonly entry: DirectoryEntry },
): Result<Tree, FileUnreadable> => {
  const shown = repoPathSchema.parse(`${request.folder}/${request.entry.name}`);
  if (request.entry.kind === "directory") {
    return readFolderTree({ ...request, folder: shown });
  }
  return {
    outcome: "ok",
    value: shown.endsWith(RECORDS_FILE_EXTENSION) ? { files: [shown], folders: [] } : NOTHING,
  };
};

const readFolderTree = (
  request: RecordsOnDiskRequest & { readonly folder: RepoPath },
): Result<Tree, FileUnreadable> => {
  const absolute = createAbsolutePath({ root: request.repoRoot, file: request.folder });
  const listed = request.directory.list({ path: absolute });
  if (listed.outcome === "failed") {
    return createUnreadable({ path: absolute, detail: listed.error.detail });
  }
  const below = mapResultsToTrees({
    results: listed.value.map((entry) => readEntryTree({ ...request, entry })),
  });
  return below.outcome === "failed"
    ? below
    : {
        outcome: "ok",
        value: joinedTrees({ trees: [{ files: [], folders: [request.folder] }, ...below.value] }),
      };
};

const presenceOf = (request: RecordsOnDiskRequest & { readonly shown: RepoPath }): FilePresence => {
  return request.fileText.exists({
    path: createAbsolutePath({ root: request.repoRoot, file: request.shown }),
  });
};

export const readRecordsOnDisk = (
  request: RecordsOnDiskRequest,
): Result<RecordsOnDisk, FileUnreadable> => {
  const single = presenceOf({ ...request, shown: request.exceptionsFile }) === "present";
  const split = presenceOf({ ...request, shown: request.exceptionsFolder }) === "present";
  const tree = split ? readFolderTree({ ...request, folder: request.exceptionsFolder }) : NO_TREE;
  if (tree.outcome === "failed") {
    return tree;
  }
  return {
    outcome: "ok",
    value: {
      files: [...(single ? [request.exceptionsFile] : []), ...tree.value.files],
      folders: tree.value.folders,
      root: single ? { kind: "repository" } : { kind: "folder", folder: request.exceptionsFolder },
    },
  };
};

export const VERSION_ONE_EXCEPTIONS = {
  exceptionsFile: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FILE_NAME),
  exceptionsFolder: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FOLDER_NAME),
};
