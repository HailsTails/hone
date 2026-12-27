import type { ProgramStop } from "../../domain/runner/program-stop.ts";
import type { TsconfigRefusal } from "../../domain/runner/tsconfig-refusal.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";
import { OXLINT_FAULT_FIELDS } from "./load-failures/oxlint-fault-fields.ts";

const TSCONFIG_REFUSAL_FIELDS: FailureFieldsTable<TsconfigRefusal> = {
  "tsconfig-unparsed": () => ["TypeScript could not read it"],
  "parser-text": ({ failure }) => [failure.text],
};

const PROGRAM_STOP_FIELDS: FailureFieldsTable<ProgramStop> = {
  "typescript-threw": ({ failure }) => [`${failure.tsconfig}: ${failure.thrown.text}`],
  "refused-elsewhere": ({ failure }) => [`${failure.file}: ${failure.refusal.text}`],
  "oxlint-run-failed": OXLINT_FAULT_FIELDS["oxlint-run-failed"],
  "oxlint-silent-exit": OXLINT_FAULT_FIELDS["oxlint-silent-exit"],
  "oxlint-said": ({ failure }) => [failure.said.map(({ text }) => text).join("; ")],
};

export const mapTsconfigRefusalToText = (request: { readonly refusal: TsconfigRefusal }): string =>
  mapFailureToFields({
    table: TSCONFIG_REFUSAL_FIELDS,
    wording: { failure: request.refusal },
  }).join("");

export const mapProgramStopToText = (request: { readonly stop: ProgramStop }): string =>
  mapFailureToFields({ table: PROGRAM_STOP_FIELDS, wording: { failure: request.stop } }).join("");
