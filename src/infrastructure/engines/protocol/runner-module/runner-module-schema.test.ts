import { describe, expect, it } from "vitest";

import { runnerCallSchema } from "./runner-module-schema.ts";

describe("runnerCallSchema", () => {
  it("accepts a runner export that is a function", () => {
    const exported = async () => ({ outcome: "ok", value: [] });

    const parsed = runnerCallSchema.safeParse(exported);

    expect(parsed.success).toBe(true);
  });

  it("refuses a runner export that is not a function", () => {
    const exported = { run: "not a function" };

    const parsed = runnerCallSchema.safeParse(exported);

    expect(parsed.success).toBe(false);
  });
});
