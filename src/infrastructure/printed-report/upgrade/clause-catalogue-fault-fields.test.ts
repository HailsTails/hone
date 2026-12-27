import { assert, describe, expect, it } from "vitest";

import type { ClauseCatalogueFault } from "../../../domain/language-layer/upgrade/clause-catalogue-fault.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { mapFailureToText } from "../load-failures/failure-fields-table.ts";
import { CLAUSE_CATALOGUE_FAULT_FIELDS } from "./clause-catalogue-fault-fields.ts";

describe("CLAUSE_CATALOGUE_FAULT_FIELDS", () => {
  it.each([
    {
      kind: "clause-listed-twice",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
        kind: "clause-listed-twice",
        clause,
      }),
      carried: / CD-1#first\b/u,
    },
    {
      kind: "clause-checked-twice",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
        kind: "clause-checked-twice",
        clause,
        symptom: "rebinding",
      }),
      carried: /\brebinding\b.* CD-1#first\b/u,
    },
    {
      kind: "form-listed-twice",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
        kind: "form-listed-twice",
        clause,
        form: "a-let",
      }),
      carried: / CD-1#first\b.*\ba-let\b/u,
    },
    {
      kind: "clause-unheld",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
        kind: "clause-unheld",
        clause,
      }),
      carried: / CD-1#first\b/u,
    },
    {
      kind: "seen-name-unheld",
      createFault: (): ClauseCatalogueFault => ({ kind: "seen-name-unheld", name: "dead-code" }),
      carried: /\bdead-code\b/u,
    },
    {
      kind: "check-out-of-sight",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
        kind: "check-out-of-sight",
        clause,
        check: "loop-keyword#loops",
        symptom: "rebinding",
      }),
      carried: /\bloop-keyword#loops\b.* CD-1#first\b.*\brebinding\b/u,
    },
    {
      kind: "sighting-unchecked",
      createFault: (clause: ClauseAddress): ClauseCatalogueFault => ({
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
        table: CLAUSE_CATALOGUE_FAULT_FIELDS,
        wording: { failure: createFault(clause.value) },
      });

      expect(text).toMatch(carried);
    },
  );
});
