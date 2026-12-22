import { z } from "zod";

import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type {
  ExceptionRepository,
  ExceptionRepositoryOf,
  RecordsSplit,
} from "../../application/ports/records/exception-repository.ts";
import {
  type DebtPair,
  createDebtPairs,
  readDebtPair,
  readEntryDebtPair,
} from "../../domain/records/discipline-exceptions/debt-pair.ts";
import type {
  PlacedEntry,
  StructuralExceptionEntry,
} from "../../domain/records/discipline-exceptions/exception-entry.ts";
import type { RecordPlace } from "../../domain/records/discipline-exceptions/exception-record.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createRuleSetFacts } from "../../domain/rule-set/rule-set-facts.ts";
import { absolutePathSchema } from "../content-files/absolute-path.ts";
import { readVersionOneJson } from "../content-files/rule-sets/rule-set-documents.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import { sortInTextOrder, RECORDS_FILE_EXTENSION } from "./exception-layout-files.ts";
import {
  exceptionEntriesOfDocument,
  foreignKeysOfDocument,
  mapEntriesToSingleFilePlaces,
} from "./exception-records.ts";
import {
  exceptionsTextWith,
  exceptionsTextWithout,
  type WritableEntry,
} from "./exceptions-text.ts";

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

type Removing = WorkingReading & { readonly fileRemoval: FileRemovalPort };

type Splitting = GroupWriting & { readonly fileRemoval: FileRemovalPort };

type Layout = "single-file" | "split" | "none";

type PathListing = Result<readonly RepoPath[], LoadFailure>;

type Placement =
  | { readonly placed: "yes"; readonly file: RepoPath }
  | { readonly placed: "no"; readonly detail: string };

type RuleFileGroup = { readonly file: RepoPath; readonly entries: readonly WritableEntry[] };

type RecordsDocument = {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly foreignKeys: readonly string[];
};

const KIND_FOLDER_OF: Readonly<Record<StructuralExceptionEntry["kind"], string>> = {
  "authorised-location": "authorised-locations",
  "file-carve-out": "file-carve-outs",
  "clause-wide-carve-out": "clause-wide-carve-outs",
};

const KIND_FOLDERS: readonly string[] = Object.values(KIND_FOLDER_OF);

const mapFileToAbsolutePath = (request: Located & { readonly file: string }): AbsolutePath =>
  absolutePathSchema.parse(request.path.join({ segments: [request.repoRoot, request.file] }));

export const mapEntryToPlacement = (request: {
  readonly entry: WritableEntry;
  readonly exceptionsFolder: RepoPath;
}): Placement => {
  const clause = clauseAddressSchema.safeParse(request.entry.clause);
  if (!clause.success) {
    return { placed: "no", detail: z.prettifyError(clause.error) };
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
): Result<Layout, LoadFailure> => {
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

const createStrayFailure = (request: Pathed & { readonly file: string }): PathListing => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: mapFileToAbsolutePath(request),
    detail: {
      kind: "unconverted",
      text: `is not a records file: ${request.exceptionsFolder} holds only the folders ${KIND_FOLDERS.join(", ")}, each holding one <discipline>${RECORDS_FILE_EXTENSION} for each discipline, inside a folder named for its rule set when that rule set is not ${TOOL_RULE_SET}`,
    },
  },
});

const readFolderEntries = (
  request: Listing & { readonly folder: string },
): Result<readonly DirectoryEntry[], LoadFailure> => {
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
): Result<RecordsDocument, LoadFailure> => {
  const path = mapFileToAbsolutePath(request);
  const document = readVersionOneJson({ fileText: request.fileText, path });
  if (document.outcome === "failed") {
    return document;
  }
  const entries = exceptionEntriesOfDocument({ document: document.value });
  return entries.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path,
          detail: { kind: "unconverted", text: entries.error.detail },
        },
      }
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
): Result<readonly StructuralExceptionEntry[], LoadFailure> => {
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

const mapEntriesToMisplacedDetail = (request: {
  readonly entries: readonly StructuralExceptionEntry[];
  readonly file: RepoPath;
  readonly exceptionsFolder: RepoPath;
}): string | undefined =>
  request.entries
    .flatMap((entry, index) => {
      const placement = mapEntryToPlacement({ entry, exceptionsFolder: request.exceptionsFolder });
      return placement.placed === "yes" && placement.file !== request.file
        ? [
            `exceptions[${index}] is a ${entry.kind} on ${entry.clause}, which belongs in ${placement.file}`,
          ]
        : [];
    })
    .at(0);

const readSplitFileEntries = (
  request: DocumentReading & { readonly file: RepoPath },
): Result<readonly PlacedEntry[], LoadFailure> => {
  const entries = readDocumentEntries(request);
  if (entries.outcome === "failed") {
    return entries;
  }
  const misplaced = mapEntriesToMisplacedDetail({
    entries: entries.value,
    file: request.file,
    exceptionsFolder: request.exceptionsFolder,
  });
  return misplaced === undefined
    ? {
        outcome: "ok",
        value: placedIn({ entries: entries.value, layout: "split", file: request.file }),
      }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: mapFileToAbsolutePath(request),
          detail: { kind: "unconverted", text: misplaced },
        },
      };
};

const readSplitEntries = (request: WorkingReading): Result<readonly PlacedEntry[], LoadFailure> => {
  const files = readSplitFiles(request);
  if (files.outcome === "failed") {
    return files;
  }
  return files.value.reduce<Result<readonly PlacedEntry[], LoadFailure>>(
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
): Result<readonly PlacedEntry[], LoadFailure> => {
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
): Result<readonly PlacedEntry[], LoadFailure> => {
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

const readCurrentText = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly target: AbsolutePath;
}): Result<string | undefined, LoadFailure> => {
  if (request.fileText.exists({ path: request.target }) === "absent") {
    return { outcome: "ok", value: undefined };
  }
  const text = request.fileText.read({ path: request.target });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: request.target, detail: text.error.detail },
      }
    : text;
};

const writeParentFolder = (
  request: Located & { readonly directory: Pick<DirectoryPort, "create">; readonly file: RepoPath },
): Result<void, LoadFailure> => {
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
): Result<void, LoadFailure> => {
  const path = mapFileToAbsolutePath({ ...request, file: request.group.file });
  const current = readCurrentText({ ...request, target: path });
  if (current.outcome === "failed") {
    return current;
  }
  const text = exceptionsTextWith({ text: current.value, entries: request.group.entries });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path,
        detail: { kind: "unconverted", text: text.error.detail },
      },
    };
  }
  const folder =
    current.value === undefined
      ? writeParentFolder({ ...request, file: request.group.file })
      : { outcome: "ok" as const, value: undefined };
  if (folder.outcome === "failed") {
    return folder;
  }
  const written = request.fileText.write({ path, text: text.value });
  return written.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unwritable", path, detail: written.error.detail } }
    : written;
};

const writeGroups = (
  request: GroupWriting & { readonly groups: readonly RuleFileGroup[] },
): Result<readonly RepoPath[], LoadFailure> =>
  request.groups.reduce<Result<readonly RepoPath[], LoadFailure>>(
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

const createUnplaceableRefusal = (
  request: Located & { readonly file: string; readonly detail: string },
): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: {
    kind: "records-unsplittable",
    path: mapFileToAbsolutePath(request),
    detail: request.detail,
  },
});

const createRuleFileGroups = (
  request: Pathed & { readonly entries: readonly WritableEntry[]; readonly from: RepoPath },
): Result<readonly RuleFileGroup[], LoadFailure> => {
  const placements = request.entries.map((entry, index) => ({
    entry,
    index,
    placement: mapEntryToPlacement({ entry, exceptionsFolder: request.exceptionsFolder }),
  }));
  const unplaced = placements.find(({ placement }) => placement.placed === "no");
  if (unplaced !== undefined && unplaced.placement.placed === "no") {
    return createUnplaceableRefusal({
      ...request,
      file: request.from,
      detail: `exceptions[${unplaced.index}] has the clause ${JSON.stringify(unplaced.entry.clause)}, which names no discipline, so no rule's file can hold it: ${unplaced.placement.detail}; fix its clause or remove it, then split again`,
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

const writeAdded = (
  request: GroupWriting & { readonly entries: readonly WritableEntry[] },
): Result<void, LoadFailure> => {
  const layout = readLayout(request);
  if (layout.outcome === "failed" || request.entries.length === 0) {
    return layout.outcome === "failed" ? layout : { outcome: "ok", value: undefined };
  }
  const groups: Result<readonly RuleFileGroup[], LoadFailure> =
    layout.value === "split"
      ? createRuleFileGroups({ ...request, from: request.exceptionsFolder })
      : { outcome: "ok", value: [{ file: request.exceptionsFile, entries: request.entries }] };
  if (groups.outcome === "failed") {
    return groups;
  }
  const written = writeGroups({ ...request, groups: groups.value });
  return written.outcome === "failed" ? written : { outcome: "ok", value: undefined };
};

const writeIndexes = (
  request: Located & {
    readonly fileText: Pick<FileTextPort, "read" | "write">;
    readonly file: RepoPath;
    readonly indexes: readonly number[];
  },
): Result<void, LoadFailure> => {
  const path = mapFileToAbsolutePath(request);
  const current = request.fileText.read({ path });
  if (current.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path, detail: current.error.detail },
    };
  }
  const text = exceptionsTextWithout({ text: current.value, indexes: request.indexes });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path,
        detail: { kind: "unconverted", text: text.error.detail },
      },
    };
  }
  const written = request.fileText.write({ path, text: text.value });
  return written.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unwritable", path, detail: written.error.detail } }
    : written;
};

const mapPairsToHeldCarveOuts = (request: {
  readonly placed: readonly PlacedEntry[];
  readonly pairs: readonly DebtPair[];
}): readonly PlacedEntry[] => {
  const removing = createDebtPairs({ pairs: request.pairs });
  return request.placed.filter(
    ({ entry }) =>
      entry.kind === "file-carve-out" &&
      readEntryDebtPair({ pairs: removing, entry }) !== undefined,
  );
};

const removeRecordsFile = (
  request: Located & { readonly fileRemoval: FileRemovalPort; readonly file: RepoPath },
): Result<void, LoadFailure> => {
  const path = mapFileToAbsolutePath(request);
  const removal = request.fileRemoval.remove({ path });
  return removal.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unwritable", path, detail: removal.error.detail } }
    : { outcome: "ok", value: undefined };
};

const emptiedSplitFile = (request: {
  readonly placed: readonly PlacedEntry[];
  readonly removing: readonly PlacedEntry[];
}): "emptied" | "kept" => {
  const [first] = request.removing;
  return first !== undefined &&
    first.place.layout === "split" &&
    request.placed.filter(({ place }) => place.file === first.place.file).length ===
      request.removing.length
    ? "emptied"
    : "kept";
};

const removeFromFile = (
  request: Located & {
    readonly fileText: Pick<FileTextPort, "read" | "write">;
    readonly fileRemoval: FileRemovalPort;
    readonly placed: readonly PlacedEntry[];
    readonly file: RepoPath;
    readonly removing: readonly PlacedEntry[];
  },
): Result<void, LoadFailure> =>
  emptiedSplitFile(request) === "emptied"
    ? removeRecordsFile(request)
    : writeIndexes({ ...request, indexes: request.removing.map(({ place }) => place.index) });

const removePairs = (
  request: Removing & { readonly pairs: readonly DebtPair[] },
): Result<readonly DebtPair[], LoadFailure> => {
  const placed = readWorkingEntries(request);
  if (placed.outcome === "failed") {
    return placed;
  }
  const held = mapPairsToHeldCarveOuts({ placed: placed.value, pairs: request.pairs });
  const byFile = [...Map.groupBy(held, ({ place }) => place.file)];
  const written = byFile.reduce<Result<void, LoadFailure>>(
    (sofar, [file, entries]) =>
      sofar.outcome === "failed"
        ? sofar
        : removeFromFile({ ...request, placed: placed.value, file, removing: entries }),
    { outcome: "ok", value: undefined },
  );
  if (written.outcome === "failed") {
    return written;
  }
  const requested = createDebtPairs({ pairs: request.pairs });
  const removed = createDebtPairs({
    pairs: held.flatMap(({ entry }) => readEntryDebtPair({ pairs: requested, entry }) ?? []),
  });
  return {
    outcome: "ok",
    value: request.pairs.filter((pair) => readDebtPair({ pairs: removed, pair }) !== undefined),
  };
};

const createForeignKeysRefusal = (
  request: Pathed & { readonly foreignKeys: readonly string[] },
): Result<never, LoadFailure> =>
  createUnplaceableRefusal({
    ...request,
    file: request.exceptionsFile,
    detail: `holds the keys ${request.foreignKeys.map((key) => JSON.stringify(key)).join(", ")} beside version and exceptions, and the split layout has no file to keep them in; remove them or keep them elsewhere, then split again`,
  });

const createSingleFileSplit = (request: Splitting): Result<RecordsSplit, LoadFailure> => {
  const document = readRecordsDocument({ ...request, file: request.exceptionsFile });
  if (document.outcome === "failed") {
    return document;
  }
  if (document.value.entries.length === 0) {
    return { outcome: "ok", value: { effect: "no-records", path: request.exceptionsFile } };
  }
  if (document.value.foreignKeys.length > 0) {
    return createForeignKeysRefusal({ ...request, foreignKeys: document.value.foreignKeys });
  }
  const groups = createRuleFileGroups({
    ...request,
    entries: document.value.entries,
    from: request.exceptionsFile,
  });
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

const createSplit = (request: Splitting): Result<RecordsSplit, LoadFailure> => {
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
  add: (addition) => writeAdded({ ...request, entries: addition.entries }),
  remove: (removal) => removePairs({ ...request, pairs: removal.pairs }),
  moveToSplitLayout: () => createSplit(request),
});

export const createExceptionRepositories =
  (ports: ExceptionLayoutPorts & ExceptionLayoutPaths): ExceptionRepositoryOf =>
  (request) =>
    createExceptionRepository({ ...ports, repoRoot: request.repoRoot });
