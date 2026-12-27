import { describe, expect, it } from "vitest";

import { argumentProblemSchema } from "./argument-problem-schema.ts";

describe("argumentProblemSchema", () => {
  it.each([
    { kind: "command-missing" },
    { kind: "option-unknown", subcommand: "authorise", given: "--symptom" },
    {
      kind: "option-required",
      subcommand: "explain",
      option: {
        takes: "value",
        name: "--name",
        value: "<name>",
        need: "required",
        occurrence: "once",
        summary: "a check address",
      },
    },
    {
      kind: "option-repeated",
      option: { takes: "nothing", name: "--repoint", summary: "replace the held location" },
    },
    { kind: "target-with-base-revision" },
    { kind: "file-invalid", given: "../outside.ts" },
    { kind: "answers-unowned", given: "Acme/loop-keyword" },
  ])("reads $kind back as it was written", (problem) => {
    const parsed = argumentProblemSchema.safeParse(problem);

    expect(parsed).toEqual({ success: true, data: problem });
  });

  it.each([
    { kind: "option-unknown", subcommand: "lint", given: "--symptom" },
    {
      kind: "value-missing",
      option: {
        takes: "value",
        name: "--symptom",
        value: "<name>",
        need: "required",
        occurrence: "once",
        summary: "a symptom",
      },
    },
  ])("refuses a problem naming a command or option Hone does not have", (problem) => {
    const parsed = argumentProblemSchema.safeParse(problem);

    expect(parsed.success).toBe(false);
  });

  it("refuses words that name no kind of problem", () => {
    const problem = { kind: "unconverted", text: "the tree is not JSON" };

    const parsed = argumentProblemSchema.safeParse(problem);

    expect(parsed.success).toBe(false);
  });
});
