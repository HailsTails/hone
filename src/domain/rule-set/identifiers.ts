import type { ClauseId, DisciplineId, RuleSetName } from "./identifier-types.ts";

export const LOWERCASE_NAME = /^[a-z][a-z0-9-]*$/;
export const DISCIPLINE_ID_PATTERN = /^[A-Z]{2,4}-[0-9]+[a-z]?$/;

export const NOT_RUN = "not-run";

export const NOT_ADOPTED = "not-adopted";

export const isRuleSetName = (text: string): text is RuleSetName => LOWERCASE_NAME.test(text);
export const isDisciplineId = (text: string): text is DisciplineId =>
  DISCIPLINE_ID_PATTERN.test(text);
export const isClauseId = (text: string): text is ClauseId => LOWERCASE_NAME.test(text);
