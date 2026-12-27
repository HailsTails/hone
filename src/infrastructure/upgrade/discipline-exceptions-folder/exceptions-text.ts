import type { StructuralExceptionEntry } from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";

const INDENT_SPACES = 2;

export const mapEntriesToRecordsText = (request: {
  readonly entries: readonly StructuralExceptionEntry[];
}): string =>
  `${JSON.stringify({ version: 1, exceptions: request.entries }, null, INDENT_SPACES)}\n`;
