import { z } from "zod";

import type {
  ClauseId,
  DisciplineId,
} from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import {
  isClauseId,
  isDisciplineId,
  type VersionOneTextForm,
} from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import { createBrandedTextSchema } from "../../content-files/branded-schema.ts";
import type { Equal } from "../../engines/protocol/runner-module/type-equality.ts";

export const disciplineIdSchema = createBrandedTextSchema<DisciplineId, VersionOneTextForm>({
  text: z.string(),
  isBranded: isDisciplineId,
  form: "discipline-id",
});
export const clauseIdSchema = createBrandedTextSchema<ClauseId, VersionOneTextForm>({
  text: z.string(),
  isBranded: isClauseId,
  form: "clause-id",
});

export const isDisciplineIdSchemaEqual: Equal<
  z.output<typeof disciplineIdSchema>,
  DisciplineId
> = true;
export const isClauseIdSchemaEqual: Equal<z.output<typeof clauseIdSchema>, ClauseId> = true;
