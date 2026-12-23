import { describe, expect, it } from "vitest";

import { toolFaultSchema } from "./tool-fault-schema.ts";

describe("toolFaultSchema", () => {
  it.each([
    { kind: "unconverted", text: "ESLint exited 2" },
    { kind: "piece-unreadable", pieceFile: "/install/piece.json", detail: "EACCES" },
    {
      kind: "piece-unbuilt",
      pieceFile: "/install/piece.json",
      fault: { kind: "piece-rule-missing", rule: "no-loops" },
    },
    { kind: "check-rule-missing", ruleId: "hone/symptom-a#check-b" },
    {
      kind: "namespace-plugin-unbuilt",
      namespace: "acme",
      fault: { kind: "plugin-unloadable", path: "/repo/plugin.ts", detail: "SyntaxError" },
    },
  ])("reads a tool fault of $kind back with its data", (fault) => {
    const parsed = toolFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a piece fault that isn't one", () => {
    const fault = {
      kind: "piece-unbuilt",
      pieceFile: "/install/piece.json",
      fault: { kind: "piece-rule-missing" },
    };

    const parsed = toolFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
