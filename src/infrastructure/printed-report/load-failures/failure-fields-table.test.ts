import { describe, expect, it } from "vitest";

import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

type Spill = { readonly kind: "spilled"; readonly litres: number } | { readonly kind: "dry" };

type Wording = { readonly unit: string };

const SPILL_FIELDS: FailureFieldsTable<Spill, Wording> = {
  spilled: ({ failure, unit }) => [failure.kind, `${failure.litres} ${unit}`],
  dry: ({ failure }) => [failure.kind],
};

describe("mapFailureToFields", () => {
  it("words a failure with the entry for its kind and the wording it is given", () => {
    const failure: Spill = { kind: "spilled", litres: 3 };

    const fields = mapFailureToFields({ table: SPILL_FIELDS, wording: { failure, unit: "l" } });

    expect(fields).toEqual(["spilled", "3 l"]);
  });

  it("words another kind with its own entry", () => {
    const failure: Spill = { kind: "dry" };

    const fields = mapFailureToFields({ table: SPILL_FIELDS, wording: { failure, unit: "l" } });

    expect(fields).toEqual(["dry"]);
  });
});
