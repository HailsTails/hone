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
      name: "each refused case of a clause, on a line of its own",
      createFault: (): RuleSetFault => ({
        kind: "clause-cases-refused",
        faults: [
          { kind: "field-refused", path: ["flag", 3], refusal: { kind: "missing" } },
          {
            kind: "case-layers-refused",
            sourceCase: "two-cores",
            fault: { kind: "layer-named-twice", layer: "core" },
          },
        ],
      }),
      carried: /^✖ flag\.3\b[^\n]*\n✖ [^\n]*\btwo-cores\b[^\n]*\bcore\b[^\n]*$/u,
    },
    {
      name: "each refused field of a piece file, on a line of its own",
      createFault: (): RuleSetFault => ({
        kind: "fields-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["clauses", 0, "editions", 1],
            refusal: { kind: "entry-out-of-order", previous: "2" },
          },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      }),
      carried: /^✖ clauses\.0\.editions\.1 [^\n]*\b2\b[^\n]*\n✖ the whole file\b/u,
    },
    {
      name: "a folder that resolves to no path",
      createFault: ({ ruleSet }: { readonly ruleSet: RuleSetName }): RuleSetFault => ({
        kind: "folder-unresolvable",
        ruleSet,
      }),
      carried: /\bacme\b/u,
    },
    {
      name: "a clause no piece runs",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): RuleSetFault => ({
        kind: "clause-without-piece",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
    {
      name: "a clause with no examples",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): RuleSetFault => ({
        kind: "clause-without-examples",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
    {
      name: "a clause with no forms",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): RuleSetFault => ({
        kind: "clause-without-forms",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
    {
      name: "a path outside the repository",
      createFault: (): RuleSetFault => ({
        kind: "path-not-in-repository",
        file: "helpers/a\\b.ts",
      }),
      carried: /^helpers\/a\\b\.ts /u,
    },
    {
      name: "a clause whose settings name no module",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): RuleSetFault => ({
        kind: "piece-module-missing",
        clause: clause.clause,
      }),
      carried: /\bdrafts\b/u,
    },
    {
      name: "a name given to no clause",
      createFault: ({ ruleSet }: { readonly ruleSet: RuleSetName }): RuleSetFault => ({
        kind: "name-without-clause",
        name: "AC-9#gone",
        ruleSet,
      }),
      carried: /^AC-9#gone\b.*\bacme\b/u,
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
