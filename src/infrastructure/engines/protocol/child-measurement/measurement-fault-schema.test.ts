import { describe, expect, it } from "vitest";

import { measurementFaultSchema } from "./measurement-fault-schema.ts";

describe("measurementFaultSchema", () => {
  it.each([
    {
      kind: "measurement-arguments-refused",
      fields: [
        {
          kind: "field-refused",
          path: [1],
          refusal: { kind: "text-misformed", form: "absolute-path" },
        },
      ],
    },
    {
      kind: "measurement-tree-unparseable",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected end of JSON input" },
    },
    {
      kind: "measurement-tree-refused",
      fields: [{ kind: "field-refused", path: ["tracked"], refusal: { kind: "missing" } }],
    },
    {
      kind: "measurement-reply-unparseable",
      status: 7,
      stderr: "heap exhausted",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected end of JSON input" },
    },
    {
      kind: "measurement-reply-refused",
      status: 7,
      stderr: "heap exhausted",
      fields: [{ kind: "field-refused", path: ["runs"], refusal: { kind: "missing" } }],
    },
    {
      kind: "measurement-unfinished",
      failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "stopped" },
    },
  ])("reads a measurement fault of $kind back with its data", (fault) => {
    const parsed = measurementFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses another parser's words as the JSON parser's", () => {
    const fault = {
      kind: "measurement-tree-unparseable",
      detail: { kind: "parser-text", parser: "eslint", text: "Parsing error" },
    };

    const parsed = measurementFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
