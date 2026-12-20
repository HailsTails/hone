import { describe, expect, it } from "vitest";

import { createHeldRules } from "./namespace-rules.ts";

describe("createHeldRules", () => {
  it("keeps each selected rule a module holds and leaves out each it does not", () => {
    const classAuthoring = { create: () => ({}) };

    const held = createHeldRules({
      selected: { "no-class-authoring": classAuthoring, "no-for-of": undefined },
    });

    expect(held).toStrictEqual({ "no-class-authoring": classAuthoring });
  });
});
