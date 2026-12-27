import type { EngineId } from "../identifier-types.ts";
import { LOWERCASE_NAME } from "../identifiers.ts";
import type { ClauseId, DisciplineId } from "./version-one-identifier-types.ts";

type VersionOneEngineIds = readonly [Extract<EngineId, "walker">, Extract<EngineId, "eslint">];
export type VersionOneEngineId = VersionOneEngineIds[number];
export const VERSION_ONE_ENGINE_IDS: VersionOneEngineIds = ["walker", "eslint"];

export type VersionOneTextForms = readonly ["clause-address", "discipline-id", "clause-id"];

export type VersionOneTextForm = VersionOneTextForms[number];

export const VERSION_ONE_TEXT_FORMS: VersionOneTextForms = [
  "clause-address",
  "discipline-id",
  "clause-id",
];

export const DISCIPLINE_ID_PATTERN = /^[A-Z]{2,4}-[0-9]+[a-z]?$/;

export const isDisciplineId = (text: string): text is DisciplineId =>
  DISCIPLINE_ID_PATTERN.test(text);

export const isClauseId = (text: string): text is ClauseId => LOWERCASE_NAME.test(text);
