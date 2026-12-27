import { describe, expect, it } from "vitest";

import { runnerModuleFaultSchema } from "./runner-module-fault-schema.ts";

describe("runnerModuleFaultSchema", () => {
  it.each([
    { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
    {
      kind: "module-refused",
      fields: [{ kind: "field-refused", path: ["conform"], refusal: { kind: "missing" } }],
    },
  ])("reads a runner module fault of $kind back with its data", (fault) => {
    const parsed = runnerModuleFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a module that cannot be loaded with no path", () => {
    const fault = { kind: "module-unloadable", detail: "ENOENT" };

    const parsed = runnerModuleFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
