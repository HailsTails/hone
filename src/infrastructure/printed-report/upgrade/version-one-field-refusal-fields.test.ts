import { describe, expect, it } from "vitest";

import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { VERSION_ONE_TEXT_FORMS } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import {
  mapVersionOneFieldRefusedToFields,
  VERSION_ONE_TEXT_FORM_REFUSALS,
} from "./version-one-field-refusal-fields.ts";

describe("mapVersionOneFieldRefusedToFields", () => {
  it.each([
    { refusal: { kind: "missing" }, given: [expect.any(String)] },
    { refusal: { kind: "value-repeated", first: 4 }, given: [expect.stringMatching(/\b4$/u)] },
    {
      refusal: { kind: "differs-from-folder", folder: "naming" },
      given: [expect.any(String), "naming"],
    },
    {
      refusal: { kind: "clause-undeclared", discipline: "naming" },
      given: [expect.any(String), "naming"],
    },
    {
      refusal: { kind: "case-edition-undeclared", edition: "3", sourceCase: "flags-a-cast" },
      given: [expect.stringMatching(/ 3, .*flags-a-cast /u)],
    },
  ] as const)(
    "gives a field refused as $refusal.kind at its path with its data",
    ({ refusal, given }) => {
      const fields = mapVersionOneFieldRefusedToFields({
        field: { kind: "field-refused", path: ["clauses", 3, "clause"], refusal },
        whole: "the piece",
      });

      expect(fields).toEqual(["clauses.3.clause", ...given]);
    },
  );

  it.each([...VERSION_ONE_TEXT_FORMS, "repo-path"] as const)(
    "gives the form %s its own text",
    (form) => {
      const fields = mapVersionOneFieldRefusedToFields({
        field: { kind: "field-refused", path: ["id"], refusal: { kind: "text-misformed", form } },
        whole: "the piece",
      });

      expect(fields).toEqual(["id", VERSION_ONE_TEXT_FORM_REFUSALS[form]]);
    },
  );

  it("names the whole as it is told to when the path is empty", () => {
    const fields = mapVersionOneFieldRefusedToFields({
      field: { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      whole: "the piece",
    });

    expect(fields).toEqual(["the piece", expect.any(String)]);
  });
});

describe("VERSION_ONE_TEXT_FORM_REFUSALS", () => {
  it("shows the form of a clause address", () => {
    const refusal = VERSION_ONE_TEXT_FORM_REFUSALS["clause-address"];

    expect(refusal).toContain(CLAUSE_ADDRESS_FORM);
  });
});
