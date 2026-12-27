import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import type { TeamConfigFault } from "../../../domain/runner/team-config-fault.ts";
import type { EslintConfigLookup } from "../../../domain/settings/eslint-config-lookup.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";

const NEAREST_LOOKUP: EslintConfigLookup = "nearest-to-file";

const FULL_STOP = ".";

const mapTextToSentence = (request: { readonly text: string }): string =>
  request.text.endsWith(FULL_STOP) ? request.text : `${request.text}${FULL_STOP}`;

export const TEAM_CONFIG_FAULT_FIELDS: FailureFieldsTable<TeamConfigFault, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  "root-config-missing": ({ failure }) => [
    "the repository root has no eslint.config.* for a root-only config lookup;",
    `add one there, or set eslintConfigLookup to ${NEAREST_LOOKUP} in ${failure.settingsFile} if ESLint runs from each package`,
  ],
  "file-config-missing": ({ failure }) => [
    `no eslint.config.* applies to ${failure.file}.`,
    `Create one at the repository root that spreads ${failure.projectionFile} last, as ${mapDocPageToText({ page: DOC_PAGES.eslintChecks })} shows.`,
  ],
  "file-config-unlocated": ({ failure }) => [
    `the ESLint config for ${failure.file} failed to load:`,
    mapTextToSentence(failure.thrown),
    "Fix that config.",
  ],
  "file-config-unloadable": ({ failure }) => [
    `${failure.configFile}, the ESLint config for ${failure.file}, failed to load:`,
    mapTextToSentence(failure.thrown),
    "Fix that config.",
  ],
  "folder-config-unloadable": ({ failure }) => [
    `${failure.configFile}, the ESLint config for ${failure.file}, failed to load:`,
    mapTextToSentence(failure.thrown),
    `Fix that config. Only if ${failure.folder} holds nothing Hone should check, add it to exclude in ${failure.settingsFile} instead.`,
  ],
};
