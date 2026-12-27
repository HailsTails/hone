import { assert, describe, expect, it } from "vitest";

import type { CatalogueFault } from "../../../domain/language-layer/catalogue-fault.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { CATALOGUE_FAULT_FIELDS } from "./catalogue-fault-fields.ts";
import { mapFailureToText } from "./failure-fields-table.ts";

describe("CATALOGUE_FAULT_FIELDS", () => {
  it.each([
    {
      fault: { kind: "name-listed-twice", listing: "rules", name: "guard-first" },
      carried: /^rules\b.*\bguard-first\b/u,
    },
    {
      fault: { kind: "example-listed-twice", recipe: "guard-clauses", example: "an-else" },
      carried: /\bguard-clauses\b.*\ban-else\b/u,
    },
    {
      fault: { kind: "case-indicated-twice", symptom: "rebinding", case: "keeps-state" },
      carried: /\brebinding\b.*\bkeeps-state\b/u,
    },
    {
      fault: {
        kind: "situation-indicated-twice",
        symptom: "rebinding",
        case: "keeps-state",
        situation: "in a test",
      },
      carried: /\brebinding\b.*\bkeeps-state\b.*\bin a test\b/u,
    },
    {
      fault: { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2" },
      carried: /\btwo-ports\b.*\bUses 2 ports\b.*\buses-2$/u,
    },
    {
      fault: {
        kind: "point-unowed",
        symptom: "late-guard",
        case: "checks-first",
        point: "fail-fast",
      },
      carried: /\blate-guard\b.*\bchecks-first at fail-fast\b.*\bchecks-first\b/u,
    },
    { fault: { kind: "divergent-bindings", symptom: "rebinding" }, carried: /\brebinding\b/u },
    {
      fault: { kind: "binding-not-reported", symptom: "rebinding", specific: "outside-party" },
      carried: /\brebinding\b.*\boutside-party\b/u,
    },
    {
      fault: {
        kind: "check-unheld",
        recipe: "guard-clauses",
        example: "an-else",
        check: "loop-keyword#loops",
      },
      carried: /\ban-else of guard-clauses\b.*\bloop-keyword#loops\b/u,
    },
    {
      fault: {
        kind: "example-not-indicated",
        recipe: "guard-clauses",
        example: "an-else",
        check: "loop-keyword#loops",
        symptom: "rebinding",
        serves: ["fail-fast", "guard-first"],
      },
      carried:
        /\ban-else of guard-clauses\b.*\bloop-keyword#loops\b.*\bguard-clauses serves fail-fast, guard-first\b.*\brebinding\b/u,
    },
    {
      fault: {
        kind: "recipe-not-indicated",
        symptom: "rebinding",
        recipe: "guard-clauses",
        serves: ["fail-fast", "guard-first"],
      },
      carried:
        /^rebinding\b.*\bguard-clauses,.*\bguard-clauses serves fail-fast, guard-first\b.*\brebinding\b/u,
    },
    {
      fault: { kind: "form-declared-twice", form: "a-let" },
      carried: /\bforms\b.*\ba-let\b/u,
    },
    {
      fault: { kind: "fix-declared-twice", fix: "Keep the values fixed." },
      carried: /\bfixes\b.*\bKeep the values fixed\./u,
    },
    {
      fault: { kind: "form-without-a-fix", check: "loop-keyword#loops", form: "a-let" },
      carried: /\bloop-keyword#loops\b.*\ba-let\b/u,
    },
    {
      fault: { kind: "fix-for-an-undeclared-form", check: "loop-keyword#loops", form: "a-while" },
      carried: /\bloop-keyword#loops\b.*\ba-while\b/u,
    },
    {
      fault: { kind: "name-unheld", listing: "symptoms", name: "guard-clauses" },
      carried: /^symptoms\b.*\bguard-clauses\b/u,
    },
    {
      fault: { kind: "record-kind-missing", recordKind: "debt" },
      carried: /^recordKinds\b.*\bdebt\b/u,
    },
  ] as const)("gives the fault $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: CATALOGUE_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });

  it.each([
    {
      kind: "clause-listed-twice",
      createFault: (clause: ClauseAddress): CatalogueFault => ({
        kind: "clause-listed-twice",
        clause,
      }),
      carried: / CD-1#first\b/u,
    },
    {
      kind: "clause-checked-twice",
      createFault: (clause: ClauseAddress): CatalogueFault => ({
        kind: "clause-checked-twice",
        clause,
        symptom: "rebinding",
      }),
      carried: /\brebinding\b.* CD-1#first\b/u,
    },
    {
      kind: "form-listed-twice",
      createFault: (clause: ClauseAddress): CatalogueFault => ({
        kind: "form-listed-twice",
        clause,
        form: "a-let",
      }),
      carried: / CD-1#first\b.*\ba-let\b/u,
    },
    {
      kind: "clause-unheld",
      createFault: (clause: ClauseAddress): CatalogueFault => ({ kind: "clause-unheld", clause }),
      carried: / CD-1#first\b/u,
    },
    {
      kind: "check-out-of-sight",
      createFault: (clause: ClauseAddress): CatalogueFault => ({
        kind: "check-out-of-sight",
        clause,
        check: "loop-keyword#loops",
        symptom: "rebinding",
      }),
      carried: /\bloop-keyword#loops\b.* CD-1#first\b.*\brebinding\b/u,
    },
    {
      kind: "sighting-unchecked",
      createFault: (clause: ClauseAddress): CatalogueFault => ({
        kind: "sighting-unchecked",
        clause,
        symptom: "rebinding",
      }),
      carried: /^CD-1#first\b.*\brebinding\b/u,
    },
  ] as const)(
    "gives the fault $kind with its clause and the data beside it",
    ({ createFault, carried }) => {
      const clause = createClauseAddress("CD-1#first");
      assert(clause.outcome === "ok");

      const text = mapFailureToText({
        table: CATALOGUE_FAULT_FIELDS,
        wording: { failure: createFault(clause.value) },
      });

      expect(text).toMatch(carried);
    },
  );
});
