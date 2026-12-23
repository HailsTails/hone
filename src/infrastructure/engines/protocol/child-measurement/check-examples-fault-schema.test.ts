import { describe, expect, it } from "vitest";

import { EXAMPLE_LISTS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import { CONVENTION_KEYS } from "../../../../domain/settings/conventions.ts";
import { checkExamplesFaultSchema } from "./check-examples-fault-schema.ts";

describe("checkExamplesFaultSchema", () => {
  it.each([
    { kind: "field-refused", path: ["flag", 3], refusal: { kind: "missing" } },
    {
      kind: "case-layers-refused",
      sourceCase: "two-cores",
      fault: { kind: "layer-named-twice", layer: "core" },
    },
    { kind: "example-of-unknown-check", example: "a-let", check: "rebinding#mistyped" },
    { kind: "shared-example-without-check", example: "a-let" },
    { kind: "example-edition-undeclared", example: "a-let", edition: "7", declared: ["1", "2"] },
  ])("reads $kind back whole", (fault) => {
    const parsed = checkExamplesFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it.each(EXAMPLE_LISTS)("reads back a check with no example under %s", (list) => {
    const fault = { kind: "check-without-example", check: "rebinding#test-body", list };

    const parsed = checkExamplesFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it.each(CONVENTION_KEYS)("reads back an example that declares %s unread", (convention) => {
    const fault = { kind: "example-convention-unread", example: "a-let", convention };

    const parsed = checkExamplesFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });
});
