import type { CommandRequest } from "../command-request.ts";
import type { ShownPathOfRepository } from "../installation/shown-path-of.ts";
import type { ExceptionEntryParser } from "./exception-entries.ts";
import type { ExceptionRepositoryOf } from "./exception-repository.ts";
import type { SelectionRepositoryOf } from "./selection-repository.ts";

export type VersionOneCommandRequest = CommandRequest & {
  readonly exceptionRepositoryOf: ExceptionRepositoryOf;
  readonly exceptionEntryParser: ExceptionEntryParser;
  readonly selectionRepositoryOf: SelectionRepositoryOf;
  readonly shownPathOfRepository: ShownPathOfRepository;
};

export type VersionOneCommandPorts = Omit<VersionOneCommandRequest, "process">;
