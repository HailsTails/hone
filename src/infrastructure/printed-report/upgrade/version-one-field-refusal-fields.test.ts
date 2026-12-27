import { describe, expect, it } from "vitest";

import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { mapFailureToFields } from "../load-failures/failure-fields-table.ts";
import {
  CLAUSE_UNDECLARED_FIELDS,
  VERSION_ONE_TEXT_FORM_REFUSALS,
} from "./version-one-field-refusal-fields.ts";

describe("CLAUSE_UNDECLARED_FIELDS", () => {
  it("gives the discipline that doesn't declare the clause", () => {
    const fields = mapFailureToFields({
      table: CLAUSE_UNDECLARED_FIELDS,
      wording: { failure: { kind: "clause-undeclared", discipline: "CD-14" } },
    });

    expect(fields).toEqual([expect.any(String), "CD-14"]);
  });
});

describe("VERSION_ONE_TEXT_FORM_REFUSALS", () => {
  it("shows the form of a clause address", () => {
    const refusal = VERSION_ONE_TEXT_FORM_REFUSALS["clause-address"];

    expect(refusal).toContain(CLAUSE_ADDRESS_FORM);
  });
});
