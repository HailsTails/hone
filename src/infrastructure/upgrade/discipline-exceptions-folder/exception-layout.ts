import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type {
  ExceptionRepository,
  ExceptionRepositoryOf,
  RecordsSplit,
} from "../../../application/ports/upgrade/exception-repository.ts";
import type {
  PlacedEntry,
  StructuralExceptionEntry,
} from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { ExceptionKind } from "../../../domain/records/upgrade/discipline-exceptions/exception-kind.ts";
import type { RecordPlace } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  ExceptionsFileFault,
  RecordsSplitFault,
} from "../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type {
  ExceptionRecordsReadFailure,
  ExceptionRecordsSplitFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { readVersionOneJson } from "../version-one-rule-sets/version-one-json.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import { sortInTextOrder, RECORDS_FILE_EXTENSION } from "./exception-layout-files.ts";
import {
  mapDocumentToExceptionEntries,
  foreignKeysOfDocument,
  mapEntriesToSingleFilePlaces,
} from "./exception-records.ts";
import { mapEntriesToRecordsText } from "./exceptions-text.ts";

export type ExceptionLayoutPorts = {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly directory: DirectoryPort;
  readonly fileRemoval: FileRemovalPort;
};

export type ExceptionLayoutPaths = {
  readonly exceptionsFile: RepoPath;
  readonly exceptionsFolder: RepoPath;
};

type Located = { readonly path: PathPort; readonly repoRoot: AbsolutePath };

type Pathed = Located & ExceptionLayoutPaths;

type Listing = Pathed & { readonly directory: Pick<DirectoryPort, "list"> };

type DocumentReading = Pathed & { readonly fileText: FileTextPort };

type WorkingReading = DocumentReading & Listing;

type GroupWriting = DocumentReading & { readonly directory: Pick<DirectoryPort, "create"> };

type Splitting = GroupWriting & { readonly fileRemoval: FileRemovalPort };

type Layout = "single-file" | "split" | "none";

type PathListing = Result<readonly RepoPath[], ExceptionRecordsReadFailure>;

type Placement = { readonly placed: "yes"; readonly file: RepoPath } | { readonly placed: "no" };

type RuleFileGroup = {
  readonly file: RepoPath;
  readonly entries: readonly StructuralExceptionEntry[];
};

type RecordsDocument = {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly foreignKeys: readonly string[];
};

const KIND_FOLDER_OF: Readonly<Record<ExceptionKind, string>> = {
  "authorised-location": "authorised-locations",
  "file-carve-out": "file-carve-outs",
  "clause-wide-carve-out": "clause-wide-carve-outs",
};

const KIND_FOLDERS: readonly string[] = Object.values(KIND_FOLDER_OF);

const mapFileToAbsolutePath = (request: Located & { readonly file: string }): AbsolutePath =>
  absolutePathSchema.parse(request.path.join({ segments: [request.repoRoot, request.file] }));

export const mapEntryToPlacement = (request: {
  readonly entry: StructuralExceptionEntry;
  readonly exceptionsFolder: RepoPath;
}): Placement => {
  const clause = clauseAddressSchema.safeParse(request.entry.clause);
  if (!clause.success) {
    return { placed: "no" };
  }
  const ruleFile = `${clause.data.discipline.toLowerCase()}${RECORDS_FILE_EXTENSION}`;
  const withinKind = [
    ...createRuleSetFacts({ ruleSet: clause.data.ruleSet }).recordsSegments,
    ruleFile,
  ].join("/");
  return {
    placed: "yes",
    file: repoPathSchema.parse(
      `${request.exceptionsFolder}/${KIND_FOLDER_OF[request.entry.kind]}/${withinKind}`,
    ),
  };
};

const readLayout = (
  request: Pathed & { readonly fileText: Pick<FileTextPort, "exists"> },
): Result<Layout, ExceptionRecordsReadFailure> => {
  const single = request.fileText.exists({
    path: mapFileToAbsolutePath({ ...request, file: request.exceptionsFile }),
  });
  const split = request.fileText.exists({
    path: mapFileToAbsolutePath({ ...request, file: request.exceptionsFolder }),
  });
  if (single === "present" && split === "present") {
    return {
      outcome: "failed",
      error: {
        kind: "records-in-both-layouts",
        path: mapFileToAbsolutePath({ ...request, file: request.exceptionsFile }),
        folder: mapFileToAbsolutePath({ ...request, file: request.exceptionsFolder }),
      },
    };
  }
  if (split === "present") {
    return { outcome: "ok", value: "split" };
  }
  return { outcome: "ok", value: single === "present" ? "single-file" : "none" };
};

const createJoinedListing = (request: {
  readonly listings: readonly PathListing[];
}): PathListing => {
  const failure = request.listings.find((listing) => listing.outcome === "failed");
  if (failure !== undefined) {
    return failure;
  }
  return {
    outcome: "ok",
    value: request.listings.flatMap((listing) => (listing.outcome === "ok" ? listing.value : [])),
  };
};

const createExceptionsFileRefusal = (
  request: Located & { readonly file: string; readonly faults: readonly ExceptionsFileFault[] },
): Result<never, ExceptionRecordsReadFailure> => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: mapFileToAbsolutePath(request),
    detail: { kind: "exceptions-file", faults: request.faults },
  },
});

const createStrayFailure = (request: Pathed & { readonly file: string }): PathListing =>
  createExceptionsFileRefusal({
    ...request,
    faults: [
      {
        kind: "outside-record-folders",
        exceptionsFolder: request.exceptionsFolder,
        recordFolders: KIND_FOLDERS,
        extension: RECORDS_FILE_EXTENSION,
      },
    ],
  });

const readFolderEntries = (
  request: Listing & { readonly folder: string },
): Result<readonly DirectoryEntry[], ExceptionRecordsReadFailure> => {
  const path = mapFileToAbsolutePath({ ...request, file: request.folder });
  const listed = request.directory.list({ path });
  return listed.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unreadable", path, detail: listed.error.detail } }
    : listed;
};

const createRecordsFileListing = (
  request: Pathed & { readonly file: string; readonly entry: DirectoryEntry },
): PathListing => {
  const path = repoPathSchema.safeParse(request.file);
  return request.entry.kind === "file" &&
    request.file.endsWith(RECORDS_FILE_EXTENSION) &&
    path.success
    ? { outcome: "ok", value: [path.data] }
    : createStrayFailure(request);
};

const readListing = (
  request: Listing & {
    readonly folder: string;
    readonly listingFor: (entry: DirectoryEntry) => PathListing;
  },
): PathListing => {
  const entries = readFolderEntries(request);
  return entries.outcome === "failed"
    ? entries
    : createJoinedListing({ listings: entries.value.map(request.listingFor) });
};

const readRuleSetFolderFiles = (request: Listing & { readonly folder: string }): PathListing =>
  readListing({
    ...request,
    listingFor: (entry) =>
      createRecordsFileListing({ ...request, file: `${request.folder}/${entry.name}`, entry }),
  });

const readKindFolderFiles = (request: Listing & { readonly folder: string }): PathListing =>
  readListing({
    ...request,
    listingFor: (entry) =>
      entry.kind === "directory"
        ? readRuleSetFolderFiles({ ...request, folder: `${request.folder}/${entry.name}` })
        : createRecordsFileListing({ ...request, file: `${request.folder}/${entry.name}`, entry }),
  });

const readSplitFiles = (request: Listing): PathListing => {
  const listing = readListing({
    ...request,
    folder: request.exceptionsFolder,
    listingFor: (entry) =>
      entry.kind === "directory" && KIND_FOLDERS.includes(entry.name)
        ? readKindFolderFiles({ ...request, folder: `${request.exceptionsFolder}/${entry.name}` })
        : createStrayFailure({ ...request, file: `${request.exceptionsFolder}/${entry.name}` }),
  });
  return listing.outcome === "failed"
    ? listing
    : { outcome: "ok", value: sortInTextOrder({ paths: listing.value }) };
};

const readRecordsDocument = (
  request: DocumentReading & { readonly file: RepoPath },
): Result<RecordsDocument, ExceptionRecordsReadFailure> => {
  const path = mapFileToAbsolutePath(request);
  const document = readVersionOneJson({ fileText: request.fileText, path });
  if (document.outcome === "failed") {
    return document;
  }
  const entries = mapDocumentToExceptionEntries({ document: document.value });
  return entries.outcome === "failed"
    ? createExceptionsFileRefusal({ ...request, faults: entries.error })
    : {
        outcome: "ok",
        value: {
          entries: entries.value,
          foreignKeys: foreignKeysOfDocument({ document: document.value }),
        },
      };
};

const readDocumentEntries = (
  request: DocumentReading & { readonly file: RepoPath },
): Result<readonly StructuralExceptionEntry[], ExceptionRecordsReadFailure> => {
  const document = readRecordsDocument(request);
  return document.outcome === "failed"
    ? document
    : { outcome: "ok", value: document.value.entries };
};

const placedIn = (request: {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly layout: RecordPlace["layout"];
  readonly file: RepoPath;
}): readonly PlacedEntry[] =>
  request.entries.map((entry, index) => ({
    place: { layout: request.layout, file: request.file, index },
    entry,
  }));

const mapEntriesToMisplacedFaults = (request: {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly file: RepoPath;
  readonly exceptionsFolder: RepoPath;
}): readonly ExceptionsFileFault[] =>
  request.entries.flatMap((entry, index): readonly ExceptionsFileFault[] => {
    const placement = mapEntryToPlacement({ entry, exceptionsFolder: request.exceptionsFolder });
    return placement.placed === "yes" && placement.file !== request.file
      ? [
          {
            kind: "record-misplaced",
            index,
            record: entry.kind,
            clause: entry.clause,
            belongsIn: placement.file,
          },
        ]
      : [];
  });

const readSplitFileEntries = (
  request: DocumentReading & { readonly file: RepoPath },
): Result<readonly PlacedEntry[], ExceptionRecordsReadFailure> => {
  const entries = readDocumentEntries(request);
  if (entries.outcome === "failed") {
    return entries;
  }
  const faults = mapEntriesToMisplacedFaults({
    entries: entries.value,
    file: request.file,
    exceptionsFolder: request.exceptionsFolder,
  });
  return faults.length > 0
    ? createExceptionsFileRefusal({ ...request, faults })
    : {
        outcome: "ok",
        value: placedIn({ entries: entries.value, layout: "split", file: request.file }),
      };
};

const readSplitEntries = (
  request: WorkingReading,
): Result<readonly PlacedEntry[], ExceptionRecordsReadFailure> => {
  const files = readSplitFiles(request);
  if (files.outcome === "failed") {
    return files;
  }
  return files.value.reduce<Result<readonly PlacedEntry[], ExceptionRecordsReadFailure>>(
    (sofar, file) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const read = readSplitFileEntries({ ...request, file });
      return read.outcome === "failed"
        ? read
        : { outcome: "ok", value: [...sofar.value, ...read.value] };
    },
    { outcome: "ok", value: [] },
  );
};

const readSingleEntries = (
  request: DocumentReading,
): Result<readonly PlacedEntry[], ExceptionRecordsReadFailure> => {
  const entries = readDocumentEntries({ ...request, file: request.exceptionsFile });
  return entries.outcome === "failed"
    ? entries
    : {
        outcome: "ok",
        value: mapEntriesToSingleFilePlaces({
          entries: entries.value,
          file: request.exceptionsFile,
        }),
      };
};

const readWorkingEntries = (
  request: WorkingReading,
): Result<readonly PlacedEntry[], ExceptionRecordsReadFailure> => {
  const layout = readLayout(request);
  if (layout.outcome === "failed") {
    return layout;
  }
  switch (layout.value) {
    case "none":
      return { outcome: "ok", value: [] };
    case "single-file":
      return readSingleEntries(request);
    case "split":
      return readSplitEntries(request);
  }
};

const writeParentFolder = (
  request: Located & { readonly directory: Pick<DirectoryPort, "create">; readonly file: RepoPath },
): Result<void, ExceptionRecordsSplitFailure> => {
  const parent = request.file.split("/").slice(0, -1).join("/");
  if (parent.length === 0) {
    return { outcome: "ok", value: undefined };
  }
  const folder = mapFileToAbsolutePath({ ...request, file: parent });
  const made = request.directory.create({ path: folder });
  return made.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unwritable", path: folder, detail: made.error.detail },
      }
    : made;
};

const writeGroup = (
  request: GroupWriting & { readonly group: RuleFileGroup },
): Result<void, ExceptionRecordsSplitFailure> => {
  const path = mapFileToAbsolutePath({ ...request, file: request.group.file });
  const folder = writeParentFolder({ ...request, file: request.group.file });
  if (folder.outcome === "failed") {
    return folder;
  }
  const written = request.fileText.write({
    path,
    text: mapEntriesToRecordsText({ entries: request.group.entries }),
  });
  return written.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unwritable", path, detail: written.error.detail } }
    : written;
};

const writeGroups = (
  request: GroupWriting & { readonly groups: readonly RuleFileGroup[] },
): Result<readonly RepoPath[], ExceptionRecordsSplitFailure> =>
  request.groups.reduce<Result<readonly RepoPath[], ExceptionRecordsSplitFailure>>(
    (sofar, group) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const written = writeGroup({ ...request, group });
      return written.outcome === "failed"
        ? written
        : { outcome: "ok", value: [...sofar.value, group.file] };
    },
    { outcome: "ok", value: [] },
  );

const createSplitRefusal = (
  request: Located & { readonly file: RepoPath; readonly fault: RecordsSplitFault },
): Result<never, ExceptionRecordsSplitFailure> => ({
  outcome: "failed",
  error: {
    kind: "records-unsplittable",
    path: mapFileToAbsolutePath(request),
    fault: request.fault,
  },
});

const createRuleFileGroups = (
  request: Pathed & {
    readonly entries: readonly StructuralExceptionEntry[];
  },
): Result<readonly RuleFileGroup[], ExceptionRecordsSplitFailure> => {
  const placements = request.entries.map((entry, index) => ({
    entry,
    index,
    placement: mapEntryToPlacement({ entry, exceptionsFolder: request.exceptionsFolder }),
  }));
  const unplaced = placements.find(({ placement }) => placement.placed === "no");
  if (unplaced !== undefined) {
    return createSplitRefusal({
      ...request,
      file: request.exceptionsFile,
      fault: {
        kind: "clause-without-discipline",
        index: unplaced.index,
        clause: unplaced.entry.clause,
      },
    });
  }
  const placed = placements.flatMap(({ entry, placement }) =>
    placement.placed === "yes" ? [{ entry, file: placement.file }] : [],
  );
  const files = sortInTextOrder({ paths: [...new Set(placed.map(({ file }) => file))] });
  return {
    outcome: "ok",
    value: files.map((file) => ({
      file,
      entries: placed.filter((candidate) => candidate.file === file).map(({ entry }) => entry),
    })),
  };
};

const createSingleFileSplit = (
  request: Splitting,
): Result<RecordsSplit, ExceptionRecordsSplitFailure> => {
  const document = readRecordsDocument({ ...request, file: request.exceptionsFile });
  if (document.outcome === "failed") {
    return document;
  }
  if (document.value.entries.length === 0) {
    return { outcome: "ok", value: { effect: "no-records", path: request.exceptionsFile } };
  }
  if (document.value.foreignKeys.length > 0) {
    return createSplitRefusal({
      ...request,
      file: request.exceptionsFile,
      fault: { kind: "keys-without-place", keys: document.value.foreignKeys },
    });
  }
  const groups = createRuleFileGroups({ ...request, entries: document.value.entries });
  if (groups.outcome === "failed") {
    return groups;
  }
  const written = writeGroups({ ...request, groups: groups.value });
  if (written.outcome === "failed") {
    return written;
  }
  const path = mapFileToAbsolutePath({ ...request, file: request.exceptionsFile });
  const removed = request.fileRemoval.remove({ path });
  return removed.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unwritable", path, detail: removed.error.detail } }
    : {
        outcome: "ok",
        value: {
          effect: "split",
          writes: [
            ...written.value.map((file) => ({ path: file, effect: "written" as const })),
            { path: request.exceptionsFile, effect: "removed" },
          ],
        },
      };
};

const createSplit = (request: Splitting): Result<RecordsSplit, ExceptionRecordsSplitFailure> => {
  const layout = readLayout(request);
  if (layout.outcome === "failed") {
    return layout;
  }
  switch (layout.value) {
    case "none":
      return { outcome: "ok", value: { effect: "no-records", path: request.exceptionsFile } };
    case "split":
      return { outcome: "ok", value: { effect: "already-split", path: request.exceptionsFolder } };
    case "single-file":
      return createSingleFileSplit(request);
  }
};

export const createExceptionRepository = (
  request: ExceptionLayoutPorts & ExceptionLayoutPaths & { readonly repoRoot: AbsolutePath },
): ExceptionRepository => ({
  read: () => readWorkingEntries(request),
  moveToSplitLayout: () => createSplit(request),
});

export const createExceptionRepositories =
  (ports: ExceptionLayoutPorts & ExceptionLayoutPaths): ExceptionRepositoryOf =>
  (request) =>
    createExceptionRepository({ ...ports, repoRoot: request.repoRoot });
