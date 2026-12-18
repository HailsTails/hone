import { describe, expect, it } from "vitest";

import { areRepoPaths, createRepoPaths } from "./repo-paths.ts";

describe("areRepoPaths", () => {
  it("holds when the check holds for every value", () => {
    const texts = { settings: "hone.config.json", projection: "hone.eslint.mjs" } as const;

    const held = areRepoPaths(texts);

    expect(held).toBe(true);
  });

  it("fails when the check fails for one value", () => {
    const texts = { settings: "hone.config.json", outside: "/repo/hone.eslint.mjs" } as const;

    const held = areRepoPaths(texts);

    expect(held).toBe(false);
  });

  it("holds for no values", () => {
    const held = areRepoPaths({});

    expect(held).toBe(true);
  });
});

describe("createRepoPaths", () => {
  it("keeps the names of the files in the repository", () => {
    const files = { settings: "hone.config.json", records: "hone-records" };

    const paths = createRepoPaths(files);

    expect(paths).toEqual({ outcome: "ok", value: files });
  });
  it("lists the values the check fails for, in written order", () => {
    const texts = { outside: "/a.ts", settings: "hone.config.json", parent: "../b.ts" } as const;

    const failing = createRepoPaths(texts);

    expect(failing).toEqual({ outcome: "failed", error: ["/a.ts", "../b.ts"] });
  });
});
