import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import {
  ENGINE_IDS,
  type ClauseId,
  type DisciplineId,
  type EngineId,
  type RuleSetName,
} from "../../domain/rule-set/identifier-types.ts";
import { isClauseId, isDisciplineId, isRuleSetName } from "../../domain/rule-set/identifiers.ts";
import { createTeamRuleSet } from "../../domain/rule-set/rule-set-facts.ts";
import { createBrandedTextSchema } from "../content-files/branded-schema.ts";
import type { DeepReadonly, Equal } from "../engines/protocol/runner-module/type-equality.ts";

const RULE_SET_NAME_FORM: TextForm = "rule-set-name";

export const ruleSetNameSchema = createBrandedTextSchema({
  text: z.string(),
  isBranded: isRuleSetName,
  form: RULE_SET_NAME_FORM,
});
export const teamRuleSetSchema = z
  .strictObject({ name: z.string() })
  .transform((declared, context) => {
    const team = createTeamRuleSet(declared);
    if (team === undefined) {
      context.addIssue({
        code: "invalid_format",
        format: RULE_SET_NAME_FORM,
        input: declared.name,
        path: ["name"],
      });
      return z.NEVER;
    }
    return team;
  });
export const ruleSetIdentitySchema = z.union([z.literal(TOOL_RULE_SET), teamRuleSetSchema]);
export const declaredRuleSetNamesSchema = z
  .object({ ruleSets: z.record(z.string(), z.unknown()) })
  .transform(({ ruleSets }): readonly string[] => Object.keys(ruleSets))
  .catch([]);
export const disciplineIdSchema = createBrandedTextSchema({
  text: z.string(),
  isBranded: isDisciplineId,
  form: "discipline-id",
});
export const clauseIdSchema = createBrandedTextSchema({
  text: z.string(),
  isBranded: isClauseId,
  form: "clause-id",
});
export const engineIdSchema = z.enum(ENGINE_IDS);

export const isRuleSetNameSchemaEqual: Equal<
  z.output<typeof ruleSetNameSchema>,
  RuleSetName
> = true;
export const isDisciplineIdSchemaEqual: Equal<
  z.output<typeof disciplineIdSchema>,
  DisciplineId
> = true;
export const isClauseIdSchemaEqual: Equal<z.output<typeof clauseIdSchema>, ClauseId> = true;
export const isEngineIdSchemaEqual: Equal<z.output<typeof engineIdSchema>, EngineId> = true;
export const isRuleSetIdentitySchemaEqual: Equal<
  DeepReadonly<z.output<typeof ruleSetIdentitySchema>>,
  RuleSetIdentity
> = true;
