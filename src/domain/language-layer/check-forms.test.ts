import { describe, expect, it } from "vitest";

import { createCheckForms } from "./check-forms.ts";

describe("createCheckForms", () => {
  it("gives each form the fix its check declares, in the forms' order", () => {
    const request = {
      forms: ["a-ternary", "a-switch"],
      fixes: { "a-switch": "State each case's outcome.", "a-ternary": "State each value." },
    };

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
    };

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
    };

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "fix-for-an-undeclared-form", form: "a-let" }],
    });
  });

  it("refuses a fix on a check whose pieces declare no form", () => {
    const request = { forms: [], fixes: { "a-let": "Keep the values fixed." } };

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "fix-for-an-undeclared-form", form: "a-let" }],
    });
  });

  it("refuses a form named like a member every object carries when its check gives no fix", () => {
    const request = { forms: ["constructor"], fixes: {} };

    const forms = createCheckForms(request);

    expect(forms).toEqual({
      outcome: "failed",
      error: [{ kind: "form-without-a-fix", form: "constructor" }],
    });
  });
});
