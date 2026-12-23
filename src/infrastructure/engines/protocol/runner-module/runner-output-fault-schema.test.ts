import { describe, expect, it } from "vitest";

import { runnerOutputFaultSchema } from "./runner-output-fault-schema.ts";

describe("runnerOutputFaultSchema", () => {
  it.each([
    { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
    {
      kind: "module-refused",
      fields: [{ kind: "field-refused", path: ["conform"], refusal: { kind: "missing" } }],
    },
    { kind: "call-threw", detail: "boom" },
    {
      kind: "output-refused",
      fields: [{ kind: "field-refused", path: ["value"], refusal: { kind: "missing" } }],
    },
    { kind: "case-without-one-verdict", check: "loops#counted", caseName: "class" },
    { kind: "verdict-on-unknown-case", check: "loops#counted", caseName: "class" },
    {
      kind: "pair-not-requested",
      observed: "inapplicable",
      check: "loops#counted",
      file: "src/a.ts",
    },
    { kind: "exception-not-requested", check: "loops#counted" },
    { kind: "options-off-not-requested", check: "loops#counted" },
    {
      kind: "file-config-refused",
      file: "src/a.ts",
      fields: [
        { kind: "field-refused", path: ["rules", "acme/no-any", 0], refusal: { kind: "missing" } },
      ],
    },
    {
      kind: "case-unlinted",
      caseName: "class",
      messages: [{ kind: "parser-text", parser: "eslint", text: "boom" }],
    },
  ])("reads a runner output fault of $kind back with its data", (fault) => {
    const parsed = runnerOutputFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a message with no parser named", () => {
    const fault = { kind: "case-unlinted", caseName: "class", messages: ["boom"] };

    const parsed = runnerOutputFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
