import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { RecordsOnDisk } from "../../application/ports/records/version-one-reading.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import {
  createAbsolutePath,
  NOT_AN_ABSOLUTE_PATH,
} from "../../domain/repository/absolute-within.ts";
import type { FilePresence } from "../../domain/repository/file-presence.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";

const SINGLE_RECORDS_FILE = repoPathOf("discipline-exceptions.json");

const SPLIT_RECORDS_FOLDER = repoPathOf("discipline-exceptions");

const RECORDS_FILE_EXTENSION = ".json";

export type RecordsOnDiskRequest = {
  readonly repoRoot: AbsolutePath;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly directory: Pick<DirectoryPort, "list">;
};

type Tree = { readonly files: readonly RepoPath[]; readonly folders: readonly RepoPath[] };

const NOTHING: Tree = { files: [], folders: [] };

const NO_TREE: Result<Tree, LoadFailure> = { outcome: "ok", value: NOTHING };

const unreadable = (request: {
  readonly path: string;
  readonly detail: string;
}): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: { kind: "file-unreadable", path: request.path, detail: request.detail },
});

const joinedTrees = (request: { readonly trees: readonly Tree[] }): Tree => ({
  files: request.trees.flatMap(({ files }) => files),
  folders: request.trees.flatMap(({ folders }) => folders),
});

const allOk = (request: {
  readonly results: readonly Result<Tree, LoadFailure>[];
}): Result<readonly Tree[], LoadFailure> => {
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

const entryTreeOf = (
  request: RecordsOnDiskRequest & { readonly folder: RepoPath; readonly entry: DirectoryEntry },
): Result<Tree, LoadFailure> => {
  const shown = repoPathSchema.parse(`${request.folder}/${request.entry.name}`);
  if (request.entry.kind === "directory") {
    return folderTreeOf({ ...request, folder: shown });
  }
  return {
    outcome: "ok",
    value: shown.endsWith(RECORDS_FILE_EXTENSION) ? { files: [shown], folders: [] } : NOTHING,
  };
};

const folderTreeOf = (
  request: RecordsOnDiskRequest & { readonly folder: RepoPath },
): Result<Tree, LoadFailure> => {
  const absolute = createAbsolutePath({ root: request.repoRoot, file: request.folder });
  if (absolute.outcome === "failed") {
    return unreadable({ path: request.folder, detail: NOT_AN_ABSOLUTE_PATH });
  }
  const listed = request.directory.list({ path: absolute.value });
  if (listed.outcome === "failed") {
    return unreadable({ path: absolute.value, detail: listed.error.detail });
  }
  const below = allOk({ results: listed.value.map((entry) => entryTreeOf({ ...request, entry })) });
  return below.outcome === "failed"
    ? below
    : {
        outcome: "ok",
        value: joinedTrees({ trees: [{ files: [], folders: [request.folder] }, ...below.value] }),
      };
};

const readPresence = (
  request: RecordsOnDiskRequest & { readonly shown: RepoPath },
): Result<FilePresence, LoadFailure> => {
  const absolute = createAbsolutePath({ root: request.repoRoot, file: request.shown });
  return absolute.outcome === "failed"
    ? unreadable({ path: request.shown, detail: NOT_AN_ABSOLUTE_PATH })
    : { outcome: "ok", value: request.fileText.exists({ path: absolute.value }) };
};

export const recordsOnDiskOf = (
  request: RecordsOnDiskRequest,
): Result<RecordsOnDisk, LoadFailure> => {
  const singlePresence = readPresence({ ...request, shown: SINGLE_RECORDS_FILE });
  if (singlePresence.outcome === "failed") {
    return singlePresence;
  }
  const splitPresence = readPresence({ ...request, shown: SPLIT_RECORDS_FOLDER });
  if (splitPresence.outcome === "failed") {
    return splitPresence;
  }
  const single = singlePresence.value === "present";
  const tree =
    splitPresence.value === "present"
      ? folderTreeOf({ ...request, folder: SPLIT_RECORDS_FOLDER })
      : NO_TREE;
  if (tree.outcome === "failed") {
    return tree;
  }
  return {
    outcome: "ok",
    value: {
      files: [...(single ? [SINGLE_RECORDS_FILE] : []), ...tree.value.files],
      folders: tree.value.folders,
      root: single ? { kind: "repository" } : { kind: "folder", folder: SPLIT_RECORDS_FOLDER },
    },
  };
};
