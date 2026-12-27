import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import type { RuleSetFault } from "../../../domain/rule-set/rule-set-fault.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { RULE_SET_FAULT_FIELDS } from "./rule-set-fault-fields.ts";

describe("RULE_SET_FAULT_FIELDS", () => {
  it.each([
    {
      name: "a folder that resolves to no path",
      createFault: ({ ruleSet }: { readonly ruleSet: RuleSetName }): RuleSetFault => ({
        kind: "folder-unresolvable",
        ruleSet,
      }),
      carried: /\bacme\b/u,
    },
    {
      name: "a clause with no forms",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): RuleSetFault => ({
        kind: "clause-without-forms",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
  ] as const)("gives $name with the data it carries", ({ createFault, carried }) => {
    const clause = createClauseAddress("acme/AC-7#drafts");
    assert(clause.outcome === "ok");
    const ruleSet = createRuleSetName("acme");
    assert(ruleSet.outcome === "ok");
    const fault = createFault({ clause: clause.value, ruleSet: ruleSet.value });

    const text = mapFailureToText({ table: RULE_SET_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });
});
