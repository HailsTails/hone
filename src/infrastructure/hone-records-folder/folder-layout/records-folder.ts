import type { DirectoryEntry } from "../../../application/ports/file-system/directory-port.ts";
import type { RecordsReader } from "../../../application/ports/records/records-reader.ts";
import type { RecordsFolderPorts } from "../../../application/ports/records/records-source-of.ts";
import type { RecordsSource } from "../../../application/ports/records/records-source.ts";
import type { WrittenRecordsDocument } from "../../../application/ports/records/written-records.ts";
import { compareCodeUnits } from "../../../domain/code-unit-order.ts";
import { NAMED_FOLDER_KINDS } from "../../../domain/records/hone-records/named-folder-kind.ts";
import {
  createRecordsPathBeneath,
  mapRecordsFileToStanding,
  RECORDS_FOLDER,
} from "../../../domain/records/hone-records/records-layout.ts";
import type { RecordsFolderFailure } from "../../../domain/records/records-folder-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import { repoPathSchema } from "../repo-path.ts";
import { createHeldRecords } from "../writing/held-records.ts";

type FolderRequest = RecordsFolderPorts & {
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
};

type Listed = Result<readonly RepoPath[], RecordsFolderFailure>;

type Documents = Result<readonly WrittenRecordsDocument[], RecordsFolderFailure>;

type DocumentsAtBase = Result<readonly WrittenRecordsDocument[], RecordsFolderFailure | GitFailure>;

const inPathOrder = (request: { readonly files: readonly RepoPath[] }): readonly RepoPath[] =>
  request.files.toSorted((left, right) => compareCodeUnits({ left, right }));

const joined = (request: { readonly listings: readonly Listed[] }): Listed => {
  const failure = request.listings.find((listing) => listing.outcome === "failed");
  return (
    failure ?? {
      outcome: "ok",
      value: request.listings.flatMap((listing) => (listing.outcome === "ok" ? listing.value : [])),
    }
  );
};

const entriesIn = (
  request: FolderRequest & { readonly folder: RepoPath },
): Result<readonly DirectoryEntry[], RecordsFolderFailure> => {
  const listed = request.directory.list({
    path: createAbsolutePath({ root: request.repoRoot, file: request.folder }),
  });
  return listed.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "records-folder-unreadable",
          folder: request.folder,
          detail: listed.error.detail,
        },
      }
    : listed;
};

const kindFolderEntryFiles = (request: {
  readonly folder: RepoPath;
  readonly entry: DirectoryEntry;
}): Listed => {
  const child = createRecordsPathBeneath({ folder: request.folder, name: request.entry.name });
  if (child.outcome === "failed") {
    return child;
  }
  return request.entry.kind === "directory"
    ? { outcome: "failed", error: { kind: "not-a-records-file", file: child.value } }
    : { outcome: "ok", value: [child.value] };
};

const kindFolderFiles = (request: FolderRequest & { readonly folder: RepoPath }): Listed => {
  const entries = entriesIn(request);
  return entries.outcome === "failed"
    ? entries
    : joined({
        listings: entries.value.map((entry) =>
          kindFolderEntryFiles({ folder: request.folder, entry }),
        ),
      });
};

const ruleSetFolderEntryFiles = (
  request: FolderRequest & { readonly folder: RepoPath; readonly entry: DirectoryEntry },
): Listed => {
  const child = createRecordsPathBeneath({ folder: request.folder, name: request.entry.name });
  if (child.outcome === "failed") {
    return child;
  }
  return request.entry.kind === "directory"
    ? kindFolderFiles({ ...request, folder: child.value })
    : { outcome: "ok", value: [child.value] };
};

const ruleSetFolderFiles = (request: FolderRequest & { readonly folder: RepoPath }): Listed => {
  const entries = entriesIn(request);
  return entries.outcome === "failed"
    ? entries
    : joined({
        listings: entries.value.map((entry) => ruleSetFolderEntryFiles({ ...request, entry })),
      });
};

const folderFiles = (
  request: FolderRequest & { readonly folder: RepoPath; readonly entry: DirectoryEntry },
): Listed =>
  NAMED_FOLDER_KINDS.some((kind) => kind === request.entry.name)
    ? kindFolderFiles(request)
    : ruleSetFolderFiles(request);

const readRecordsFolderEntryFiles = (
  request: FolderRequest & { readonly entry: DirectoryEntry },
): Listed => {
  const child = createRecordsPathBeneath({
    folder: request.recordsFolder,
    name: request.entry.name,
  });
  if (child.outcome === "failed") {
    return child;
  }
  return request.entry.kind === "directory"
    ? folderFiles({ ...request, folder: child.value })
    : { outcome: "ok", value: [child.value] };
};

const readRecordsFolderFiles = (request: FolderRequest): Listed => {
  const entries = entriesIn({ ...request, folder: request.recordsFolder });
  return entries.outcome === "failed"
    ? entries
    : joined({
        listings: entries.value.map((entry) => readRecordsFolderEntryFiles({ ...request, entry })),
      });
};

const mapFileToDocuments = (request: {
  readonly file: RepoPath;
  readonly text: string;
}): Documents => {
  const parsed = mapTextToJson({ text: request.text });
  return parsed.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "records-file-not-json", file: request.file, detail: parsed.error.text },
      }
    : { outcome: "ok", value: [{ file: request.file, document: parsed.value }] };
};

const readEachDocument = <Failure>(request: {
  readonly files: readonly RepoPath[];
  readonly documentsAt: (at: {
    readonly file: RepoPath;
  }) => Result<readonly WrittenRecordsDocument[], Failure>;
}): Result<readonly WrittenRecordsDocument[], Failure> =>
  request.files.reduce<Result<readonly WrittenRecordsDocument[], Failure>>(
    (sofar, file) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const documents = request.documentsAt({ file });
      return documents.outcome === "failed"
        ? documents
        : { outcome: "ok", value: [...sofar.value, ...documents.value] };
    },
    { outcome: "ok", value: [] },
  );

const readWorkingDocument = (request: FolderRequest & { readonly file: RepoPath }): Documents => {
  if (mapRecordsFileToStanding(request).standing === "not-a-records-file") {
    return { outcome: "failed", error: { kind: "not-a-records-file", file: request.file } };
  }
  const text = request.fileText.read({
    path: createAbsolutePath({ root: request.repoRoot, file: request.file }),
  });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "records-file-unreadable", file: request.file, detail: text.error.detail },
      }
    : mapFileToDocuments({ file: request.file, text: text.value });
};

const readWorkingDocuments = (request: FolderRequest): Documents => {
  if (
    request.fileText.exists({
      path: createAbsolutePath({ root: request.repoRoot, file: request.recordsFolder }),
    }) === "absent"
  ) {
    return { outcome: "ok", value: [] };
  }
  const files = readRecordsFolderFiles(request);
  return files.outcome === "failed"
    ? files
    : readEachDocument({
        files: inPathOrder({ files: files.value }),
        documentsAt: (at) => readWorkingDocument({ ...request, file: at.file }),
      });
};

const readBaseDocumentsAt = (
  request: FolderRequest & { readonly commit: Commit; readonly file: RepoPath },
): DocumentsAtBase => {
  const text = request.git.textInBase({
    repoRoot: request.repoRoot,
    commit: request.commit,
    file: request.file,
  });
  if (text.outcome === "failed") {
    return text;
  }
  return text.value.presence === "present-in-base"
    ? mapFileToDocuments({ file: request.file, text: text.value.text })
    : { outcome: "ok", value: [] };
};

const readBaseDocuments = (
  request: FolderRequest & { readonly commit: Commit },
): DocumentsAtBase => {
  const paths = request.gitTree.pathsAt({ repoRoot: request.repoRoot, commit: request.commit });
  if (paths.outcome === "failed") {
    return paths;
  }
  const files = paths.value.filter(
    (file) =>
      mapRecordsFileToStanding({ recordsFolder: request.recordsFolder, file }).standing !==
      "not-a-records-file",
  );
  return readEachDocument({
    files: inPathOrder({ files }),
    documentsAt: (at) => readBaseDocumentsAt({ ...request, file: at.file }),
  });
};

export const createRecordsFolder = (
  request: FolderRequest & { readonly recordsReader: RecordsReader },
): RecordsSource => ({
  read: () => {
    const documents = readWorkingDocuments(request);
    return documents.outcome === "failed"
      ? documents
      : {
          outcome: "ok",
          value: createHeldRecords({ held: documents.value, recordsReader: request.recordsReader }),
        };
  },
  readAt: (at) => {
    const documents = readBaseDocuments({ ...request, commit: at.commit });
    return documents.outcome === "failed"
      ? documents
      : { outcome: "ok", value: { documents: documents.value, unmapped: [] } };
  },
});

export const RECORDS_FOLDER_PATH = repoPathSchema.parse(RECORDS_FOLDER);
