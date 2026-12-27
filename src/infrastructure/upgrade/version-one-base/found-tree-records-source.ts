import type { BaseFileText } from "../../../application/ports/git-port.ts";
import type { RecordsFolderRequest } from "../../../application/ports/records/records-source-of.ts";
import type { RecordsSource } from "../../../application/ports/records/records-source.ts";
import type { FoundTreeExceptions } from "../../../application/ports/upgrade/exception-repository.ts";
import type {
  FoundTreeRecordsSourceOf,
  FoundTreeRecordsSource,
} from "../../../application/ports/upgrade/found-tree-records-source.ts";
import type {
  FoundTreeFileText,
  FoundTreeTextPort,
} from "../../../application/ports/upgrade/found-tree-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { FoundTreeFailure } from "../../../domain/repository/upgrade/found-tree-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { createBaseStandingDocuments } from "./base-standing-records-source.ts";
import { createVersionOneEntries } from "./version-one-entries.ts";

const mapFoundTreeTextToBaseText = (
  read: Result<FoundTreeFileText, FoundTreeFailure>,
): Result<BaseFileText, FoundTreeFailure> => {
  if (read.outcome === "failed") return read;
  return read.value.presence === "present-in-tree"
    ? { outcome: "ok", value: { presence: "present-in-base", text: read.value.text } }
    : { outcome: "ok", value: { presence: "absent-from-base" } };
};

export const createFoundTreeRecordsSource = (request: {
  readonly recordsFolder: RepoPath;
  readonly selectionFile: RepoPath;
  readonly source: Pick<RecordsSource, "read">;
  readonly exceptions: FoundTreeExceptions;
  readonly foundTree: FoundTreeTextPort;
  readonly repoRoot: AbsolutePath;
  readonly folder: Pick<
    RecordsFolderRequest,
    "fileText" | "path" | "repoRoot" | "installRoot" | "content"
  >;
}): FoundTreeRecordsSource => ({
  read: request.source.read,
  readAt: () =>
    createBaseStandingDocuments({
      recordsFolder: request.recordsFolder,
      base: { outcome: "ok", value: { documents: [], unmapped: [] } },
      entries: createVersionOneEntries({
        selectionFile: request.selectionFile,
        readEntries: request.exceptions.readAt,
        readText: ({ file }) =>
          mapFoundTreeTextToBaseText(
            request.foundTree.readText({ repoRoot: request.repoRoot, file }),
          ),
      }),
      folder: request.folder,
    }),
});

export const createFoundTreeRecordsSourceFactory =
  (bound: {
    readonly recordsFolder: RepoPath;
    readonly selectionFile: RepoPath;
  }): FoundTreeRecordsSourceOf =>
  (request) =>
  (folder) =>
    createFoundTreeRecordsSource({
      recordsFolder: bound.recordsFolder,
      selectionFile: bound.selectionFile,
      source: request.recordsSourceOf(folder),
      exceptions: request.exceptionsOf({ repoRoot: folder.repoRoot }),
      foundTree: request.foundTree,
      repoRoot: folder.repoRoot,
      folder,
    });
