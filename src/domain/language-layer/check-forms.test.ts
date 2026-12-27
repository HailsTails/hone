import { describe, expect, it } from "vitest";

import { createCheckForms } from "./check-forms.ts";

describe("createCheckForms", () => {
  it("gives each form the fix its check declares, in the forms' order", () => {
    const request = {
      forms: ["a-ternary", "a-switch"],
      fixes: { "a-switch": "State each case's outcome.", "a-ternary": "State each value." },
      formWithoutAFix: "refused",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "ok",
      value: [
        { name: "a-ternary", fix: "State each value." },
        { name: "a-switch", fix: "State each case's outcome." },
      ],
    });
  });

  it("refuses a form its check gives no fix", () => {
    const request = {
      forms: ["a-ternary", "a-switch"],
      fixes: { "a-ternary": "State each value." },
      formWithoutAFix: "refused",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "form-without-a-fix", form: "a-switch" }],
    });
  });

  it("refuses a fix for a form no piece of the check reports", () => {
    const request = {
      forms: ["a-ternary"],
      fixes: { "a-ternary": "State each value.", "a-let": "Keep the values fixed." },
      formWithoutAFix: "refused",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "fix-for-an-undeclared-form", form: "a-let" }],
    });
  });

  it("refuses a fix on a check whose pieces declare no form", () => {
    const request = {
      forms: [],
      fixes: { "a-let": "Keep the values fixed." },
      formWithoutAFix: "held",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "fix-for-an-undeclared-form", form: "a-let" }],
    });
  });

  it("refuses a form named like a member every object carries when its check gives no fix", () => {
    const request = { forms: ["constructor"], fixes: {}, formWithoutAFix: "refused" } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "form-without-a-fix", form: "constructor" }],
    });
  });

  it("holds a form its check gives no fix as missing its fix, where such a form is held", () => {
    const request = {
      forms: ["a-ternary", "a-switch"],
      fixes: { "a-ternary": "State each value." },
      formWithoutAFix: "held",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "ok",
      value: [
        { name: "a-ternary", fix: "State each value." },
        { name: "a-switch", missing: "fix" },
      ],
    });
  });

  it("still refuses a fix for an undeclared form where a form without a fix is held", () => {
    const request = {
      forms: ["a-ternary"],
      fixes: { "a-let": "Keep the values fixed." },
      formWithoutAFix: "held",
    } as const;

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "fix-for-an-undeclared-form", form: "a-let" }],
    });
  });
});
