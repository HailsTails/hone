import { describe, expect, it } from "vitest";

import type { MeasurementFault } from "../../../domain/report/measurement-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { MEASUREMENT_FAULT_FIELDS } from "./measurement-fault-fields.ts";

describe("MEASUREMENT_FAULT_FIELDS", () => {
  it.each<{ readonly fault: MeasurementFault; readonly carried: RegExp }>([
    {
      fault: {
        kind: "measurement-arguments-refused",
        fields: [
          { kind: "field-refused", path: [1], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried: /^arguments-invalid\b[^\n]*✖ 1\b[^\n]*\n✖ the arguments\b/u,
    },
    {
      fault: {
        kind: "measurement-tree-unparseable",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected token q" },
      },
      carried: /^arguments-invalid\b.*\bUnexpected token q$/u,
    },
    {
      fault: {
        kind: "measurement-tree-refused",
        fields: [
          { kind: "field-refused", path: ["tracked"], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried: /^arguments-invalid\b[^\n]*✖ tracked\b[^\n]*\n✖ the tree\b/u,
    },
    {
      fault: {
        kind: "measurement-reply-unparseable",
        status: 37,
        stderr: "heap exhausted\n",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected token q" },
      },
      carried: /^unexpected-error\b[^\n]*\b37\b[^\n]*\bUnexpected token q\n.*\bheap exhausted$/u,
    },
    {
      fault: {
        kind: "measurement-reply-refused",
        status: 37,
        stderr: "heap exhausted\n",
        fields: [
          { kind: "field-refused", path: ["runs"], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried:
        /^unexpected-error\b[^\n]*\b37\b[^\n]*✖ runs\b[^\n]*\n✖ the reply\b[^\n]*\n.*\bheap exhausted$/u,
    },
    {
      fault: {
        kind: "measurement-unfinished",
        failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "heap exhausted" },
      },
      carried: /^unexpected-error\b.*\bSIGKILL\b.*\bheap exhausted$/su,
    },
  ])("prints $fault.kind under its load failure kind with the data it carries", (given) => {
    const text = mapFailureToText({
      table: MEASUREMENT_FAULT_FIELDS,
      wording: { failure: given.fault },
    });

    expect(text).toMatch(given.carried);
  });

  it("adds no line for a child that wrote no error output", () => {
    const failure: MeasurementFault = {
      kind: "measurement-reply-unparseable",
      status: 0,
      stderr: "\n",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected token q" },
    };

    const text = mapFailureToText({ table: MEASUREMENT_FAULT_FIELDS, wording: { failure } });

    expect(text).toMatch(/\bUnexpected token q$/u);
  });
});
