import { z } from "zod";

import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ToolRuleSet } from "../../../domain/rule-set/rule-set-identity-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { clauseAddressOf } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneTextForm } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import { createReadTextSchema } from "../../content-files/text-form-schema.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import { ruleSetIdentitySchema } from "../../hone-config-file/identifiers.ts";
import {
  clauseIdSchema,
  disciplineIdSchema,
} from "../version-one-rule-sets/version-one-identifier-schemas.ts";

export const isToolRuleSetEqual: Equal<typeof TOOL_RULE_SET, ToolRuleSet> = true;

export const clauseAddressObjectSchema = z.object({
  ruleSet: ruleSetIdentitySchema,
  discipline: disciplineIdSchema,
  clause: clauseIdSchema,
});

export const isClauseAddressObjectSchemaEqual: Equal<
  DeepReadonly<z.output<typeof clauseAddressObjectSchema>>,
  ClauseAddress
> = true;

export const clauseAddressSchema = createReadTextSchema<ClauseAddress, VersionOneTextForm>({
  form: "clause-address",
  readText: (text): ClauseAddress | undefined => {
    const address = clauseAddressOf({ text });
    return address === "not-a-clause-address" ? undefined : address;
  },
});

export const clauseAddressTextSchema = z.stringFormat<VersionOneTextForm>(
  "clause-address",
  (text) => clauseAddressOf({ text }) !== "not-a-clause-address",
);
