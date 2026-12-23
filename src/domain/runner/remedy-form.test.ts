import { describe, expect, it } from "vitest";

import { mapRemedyToForm } from "./remedy-form.ts";

describe("mapRemedyToForm", () => {
  it("names the form a remedy states", () => {
    const remedy = { form: "a-cast-through-unknown" };

    const form = mapRemedyToForm(remedy);

    expect(form).toBe("a-cast-through-unknown");
  });

  it("names unresolved-reference for a remedy that carries an unresolved reference", () => {
    const remedy = {
      unresolved: { kind: "reference-missing", reference: "./tsconfig.app.json" },
    } as const;

    const form = mapRemedyToForm(remedy);

    expect(form).toBe("unresolved-reference");
  });
});
