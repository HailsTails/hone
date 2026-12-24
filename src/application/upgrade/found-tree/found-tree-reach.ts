import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type {
  ExceptionRepository,
  FoundTreeExceptions,
} from "../../ports/records/exception-repository.ts";
import type {
  CreateFoundTreeRecordsSource,
  FoundTreeRecordsSourceOf,
  RecordsSourceOf,
} from "../../ports/records/records-source-of.ts";
import type { LoadFailureDetail } from "../../ports/report/load-failure-detail.ts";
import type { FoundTreeTextPort } from "../../ports/upgrade/found-tree-text.ts";
import type { VersionOneCommandRequest } from "../../ports/version-one-command-request.ts";
import type { VersionOneCheckInput } from "../record-answers/version-one-check-input.ts";
import { foundTreeExceptionsOf } from "./found-tree-exceptions.ts";
import {
  createFoundTreeText,
  type FoundTreeChanges,
  createFoundTreeGit,
} from "./found-tree-git.ts";

export const FOUND_TREE_REVISION = "the tree the upgrade found";

export type FoundTreeCheckReach = {
  readonly exceptions: Pick<ExceptionRepository, "read"> & FoundTreeExceptions;
  readonly foundTree: FoundTreeTextPort;
};

export const createFoundTreeCheckReach = (request: {
  readonly check: Pick<VersionOneCheckInput, "fileText" | "path" | "exceptionRepository">;
  readonly mapLoadFailureToDetail: LoadFailureDetail;
}): FoundTreeCheckReach => ({
  exceptions: foundTreeExceptionsOf({
    repository: request.check.exceptionRepository,
    mapLoadFailureToDetail: request.mapLoadFailureToDetail,
  }),
  foundTree: createFoundTreeText({ fileText: request.check.fileText, path: request.check.path }),
});

export const createFoundTreeRunReach = (
  request: FoundTreeChanges & {
    readonly recordsSourceOf: RecordsSourceOf;
    readonly createFoundTreeRecordsSourceFactory: FoundTreeRecordsSourceOf;
    readonly mapLoadFailureToDetail: LoadFailureDetail;
    readonly command: Pick<VersionOneCommandRequest, "git" | "path" | "exceptionRepositoryOf"> & {
      readonly fileText: Pick<FileTextPort, "read" | "exists">;
    };
  },
): {
  readonly git: Pick<GitPort, "trackedEntries">;
  readonly recordsSourceOf: CreateFoundTreeRecordsSource;
} => ({
  git: createFoundTreeGit({
    git: request.command.git,
    written: request.written,
    removed: request.removed,
  }),
  recordsSourceOf: request.createFoundTreeRecordsSourceFactory({
    recordsSourceOf: request.recordsSourceOf,
    exceptionsOf: (located) =>
      foundTreeExceptionsOf({
        repository: request.command.exceptionRepositoryOf(located),
        mapLoadFailureToDetail: request.mapLoadFailureToDetail,
      }),
    foundTree: createFoundTreeText({
      fileText: request.command.fileText,
      path: request.command.path,
    }),
  }),
});
