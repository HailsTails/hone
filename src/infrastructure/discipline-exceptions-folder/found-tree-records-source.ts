import type { GitPort } from "../../application/ports/git-port.ts";
import type { FoundTreeExceptions } from "../../application/ports/records/exception-repository.ts";
import type { FoundTreeRecordsSourceOf } from "../../application/ports/records/records-source-of.ts";
import type { RecordsSource } from "../../application/ports/records/records-source.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createBaseStandingRecordsSource } from "./base-standing-records-source.ts";
import { createVersionOneEntries } from "./version-one-entries.ts";

export const createFoundTreeRecordsSource = (request: {
  readonly recordsFolder: RepoPath;
  readonly selectionFile: RepoPath;
  readonly source: RecordsSource;
  readonly exceptions: FoundTreeExceptions;
  readonly git: Pick<GitPort, "textInBase">;
  readonly repoRoot: AbsolutePath;
  readonly catalogue: SymptomCatalogue;
}): RecordsSource =>
  createBaseStandingRecordsSource({
    recordsFolder: request.recordsFolder,
    source: {
      read: request.source.read,
      readAt: () => ({ outcome: "ok", value: { documents: [], unmapped: [] } }),
    },
    entries: createVersionOneEntries({
      repository: request.exceptions,
      selectionFile: request.selectionFile,
      git: request.git,
      repoRoot: request.repoRoot,
    }),
    catalogue: request.catalogue,
  });

export const createFoundTreeRecordsSourceOf =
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
      git: folder.git,
      repoRoot: folder.repoRoot,
      catalogue: folder.catalogue,
    });
