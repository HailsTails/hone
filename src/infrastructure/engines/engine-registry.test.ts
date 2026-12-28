import { describe, expect, it } from "vitest";

import { ENGINE_REGISTRY } from "./engine-registry.ts";

describe("ENGINE_REGISTRY", () => {
  it("names each engine by its id", () => {
    expect(ENGINE_REGISTRY).toEqual([
      { name: "walker" },
      { name: "eslint" },
      { name: "oxlint" },
      { name: "review" },
    ]);
  });
});
