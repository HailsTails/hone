import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { RecordsSourceOf } from "../../ports/records/records-source-of.ts";
import type {
  ExceptionRepository,
  FoundTreeExceptions,
} from "../../ports/upgrade/exception-repository.ts";
import type {
  CreateFoundTreeRecordsSource,
  FoundTreeRecordsSourceOf,
} from "../../ports/upgrade/found-tree-records-source.ts";
import type { FoundTreeTextPort } from "../../ports/upgrade/found-tree-text.ts";
import type { VersionOneCommandRequest } from "../../ports/upgrade/version-one-command-request.ts";
import type { VersionOneCheckInput } from "../record-answers/version-one-check-input.ts";
import { createFoundTreeExceptions } from "./found-tree-exceptions.ts";
import {
  createFoundTreeText,
  type FoundTreeChanges,
  createFoundTreeGit,
} from "./found-tree-git.ts";

export type FoundTreeCheckReach = {
  readonly exceptions: Pick<ExceptionRepository, "read"> & FoundTreeExceptions;
  readonly foundTree: FoundTreeTextPort;
};

export const createFoundTreeCheckReach = (request: {
  readonly check: Pick<VersionOneCheckInput, "fileText" | "path" | "exceptionRepository">;
}): FoundTreeCheckReach => ({
  exceptions: createFoundTreeExceptions({
    repository: request.check.exceptionRepository,
  }),
  foundTree: createFoundTreeText({ fileText: request.check.fileText, path: request.check.path }),
});

export const createFoundTreeRunReach = (
  request: FoundTreeChanges & {
    readonly recordsSourceOf: RecordsSourceOf;
    readonly createFoundTreeRecordsSourceFactory: FoundTreeRecordsSourceOf;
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
      createFoundTreeExceptions({
        repository: request.command.exceptionRepositoryOf(located),
      }),
    foundTree: createFoundTreeText({
      fileText: request.command.fileText,
      path: request.command.path,
    }),
  }),
});
