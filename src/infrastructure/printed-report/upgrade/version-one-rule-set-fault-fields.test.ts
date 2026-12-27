import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { VersionOneRuleSetFault } from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import { mapFailureToText } from "../load-failures/failure-fields-table.ts";
import {
  CLAUSE_WITHOUT_FORMS_FIELDS,
  VERSION_ONE_RULE_SET_FAULT_FIELDS,
} from "./version-one-rule-set-fault-fields.ts";

describe("VERSION_ONE_RULE_SET_FAULT_FIELDS", () => {
  it.each([
    {
      name: "each refused field of a piece file, on a line of its own",
      createFault: (): VersionOneRuleSetFault => ({
        kind: "version-one-fields-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["clauses", 0, "clause"],
            refusal: { kind: "clause-undeclared", discipline: "AC-7" },
          },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      }),
      carried: /^✖ clauses\.0\.clause [^\n]*\bAC-7\n✖ the whole file\b/u,
    },
    {
      name: "each refused case of a clause, on a line of its own",
      createFault: (): VersionOneRuleSetFault => ({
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
      name: "a clause no piece runs",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): VersionOneRuleSetFault => ({
        kind: "clause-without-piece",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
    {
      name: "a clause with no examples",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): VersionOneRuleSetFault => ({
        kind: "clause-without-examples",
        clause,
      }),
      carried: /\bacme\/AC-7#drafts\b/u,
    },
    {
      name: "a path outside the repository",
      createFault: (): VersionOneRuleSetFault => ({
        kind: "path-not-in-repository",
        file: "helpers/a\\b.ts",
      }),
      carried: /^helpers\/a\\b\.ts /u,
    },
    {
      name: "a clause whose settings name no module",
      createFault: ({ clause }: { readonly clause: ClauseAddress }): VersionOneRuleSetFault => ({
        kind: "piece-module-missing",
        clause: clause.clause,
      }),
      carried: /\bdrafts\b/u,
    },
    {
      name: "a name given to no clause",
      createFault: ({ ruleSet }: { readonly ruleSet: RuleSetName }): VersionOneRuleSetFault => ({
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

    const text = mapFailureToText({
      table: VERSION_ONE_RULE_SET_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });
});

describe("CLAUSE_WITHOUT_FORMS_FIELDS", () => {
  it("gives the clause whose forms no piece declares", () => {
    const clause = createClauseAddress("acme/AC-7#drafts");
    assert(clause.outcome === "ok");

    const text = mapFailureToText({
      table: CLAUSE_WITHOUT_FORMS_FIELDS,
      wording: { failure: { kind: "clause-without-forms", clause: clause.value } },
    });

    expect(text).toMatch(/\bacme\/AC-7#drafts\b/u);
  });
});
