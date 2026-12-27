import { describe, expect, it } from "vitest";

import { areRepoPaths } from "./repo-paths.ts";

describe("areRepoPaths", () => {
  it("accepts settings and projection paths within the repository", () => {
    const texts = { settings: "hone.config.json", projection: "hone.eslint.mjs" } as const;

    const valid = areRepoPaths(texts);

    expect(valid).toBe(true);
  });

  it("rejects an absolute projection path among repository paths", () => {
    const texts = { settings: "hone.config.json", outside: "/repo/hone.eslint.mjs" } as const;

    const valid = areRepoPaths(texts);

    expect(valid).toBe(false);
  });

  it("accepts an empty group of paths", () => {
    const valid = areRepoPaths({});

    expect(valid).toBe(true);
  });
});
