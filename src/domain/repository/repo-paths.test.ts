import { describe, expect, it } from "vitest";

import { areRepoPaths, createRepoPaths } from "./repo-paths.ts";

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

describe("createRepoPaths", () => {
  it("keeps the names of the files in the repository", () => {
    const files = { settings: "hone.config.json", records: "hone-records" };

    const paths = createRepoPaths(files);

    expect(paths).toEqual({ outcome: "ok", value: files });
  });

  it("lists absolute and escaping paths in written order", () => {
    const texts = { outside: "/a.ts", settings: "hone.config.json", parent: "../b.ts" } as const;

    const failing = createRepoPaths(texts);

    expect(failing).toEqual({ outcome: "failed", error: ["/a.ts", "../b.ts"] });
  });
});
