import { describe, expect, it } from "vitest";

import type { ToolFault } from "../../../domain/runner/tool-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { TOOL_FAULT_FIELDS } from "./tool-fault-fields.ts";

describe("TOOL_FAULT_FIELDS", () => {
  it.each<{ readonly fault: ToolFault; readonly carried: RegExp }>([
    { fault: { kind: "unconverted", text: "ESLint exited 2" }, carried: /^ESLint exited 2$/u },
    {
      fault: { kind: "piece-unreadable", pieceFile: "/install/piece.json", detail: "EACCES" },
      carried: /\/install\/piece\.json\b.*\bEACCES$/u,
    },
    {
      fault: {
        kind: "piece-unbuilt",
        pieceFile: "/install/piece.json",
        fault: { kind: "plugin-unloadable", path: "/install/plugin.ts", detail: "SyntaxError" },
      },
      carried: /\/install\/piece\.json\b.*\/install\/plugin\.ts\b.*\bSyntaxError$/u,
    },
    {
      fault: { kind: "check-rule-missing", ruleId: "hone/symptom-a#check-b" },
      carried: /\bhone\/symptom-a#check-b\b/u,
    },
    {
      fault: {
        kind: "namespace-plugin-unbuilt",
        namespace: "acme",
        fault: { kind: "plugin-unloadable", path: "/repo/plugin.ts", detail: "ENOENT" },
      },
      carried: /\bacme\b.*\/repo\/plugin\.ts\b.*\bENOENT$/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({ table: TOOL_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });
});
