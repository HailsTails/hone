import { describe, expect, it } from "vitest";

import type { CheckExamplesFault } from "../../../domain/rule-set/check-examples-fault.ts";
import { CHECK_EXAMPLES_FAULT_FIELDS } from "./check-examples-fault-fields.ts";
import { mapFailureToText } from "./failure-fields-table.ts";

describe("CHECK_EXAMPLES_FAULT_FIELDS", () => {
  it.each<{ readonly fault: CheckExamplesFault; readonly carried: RegExp }>([
    {
      fault: { kind: "field-refused", path: ["flag", 3], refusal: { kind: "missing" } },
      carried: /^flag\.3\b/u,
    },
    {
      fault: {
        kind: "case-layers-refused",
        sourceCase: "two-cores",
        fault: { kind: "layer-named-twice", layer: "core" },
      },
      carried: /\btwo-cores\b.*\bcore\b/u,
    },
    {
      fault: { kind: "example-of-unknown-check", example: "a-let", check: "rebinding#mistyped" },
      carried: /\ba-let\b.*\brebinding#mistyped\b/u,
    },
    {
      fault: { kind: "shared-example-without-check", example: "a-let" },
      carried: /\ba-let\b/u,
    },
    {
      fault: { kind: "check-without-example", check: "rebinding#test-body", list: "allow" },
      carried: /\ballow\b.*\brebinding#test-body\b/u,
    },
    {
      fault: {
        kind: "example-edition-undeclared",
        example: "a-let",
        edition: "7",
        declared: ["1", "2"],
      },
      carried: /\ba-let\b.*\b7\b.*\b1, 2\b/u,
    },
    {
      fault: { kind: "example-convention-unread", example: "a-let", convention: "generated" },
      carried: /\ba-let\b.*\bgenerated\b/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: CHECK_EXAMPLES_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });
});
