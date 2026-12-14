import { describe, expect, it } from "vitest";

import { isRepoPath } from "../repository/repo-path.ts";
import { isEveryValue, listFailingValues } from "./every-value.ts";

describe("isEveryValue", () => {
  it("holds when the check holds for every value", () => {
    const texts = { settings: "hone.config.json", projection: "hone.eslint.mjs" } as const;

    const held = isEveryValue(texts, isRepoPath);

    expect(held).toBe(true);
  });

  it("fails when the check fails for one value", () => {
    const texts = { settings: "hone.config.json", outside: "/repo/hone.eslint.mjs" } as const;

    const held = isEveryValue(texts, isRepoPath);

    expect(held).toBe(false);
  });

  it("holds for no values", () => {
    const held = isEveryValue({}, isRepoPath);

    expect(held).toBe(true);
  });
});

describe("listFailingValues", () => {
  it("lists the values the check fails for, in written order", () => {
    const texts = { outside: "/a.ts", settings: "hone.config.json", parent: "../b.ts" } as const;

    const failing = listFailingValues({ texts, check: isRepoPath });

    expect(failing).toEqual(["/a.ts", "../b.ts"]);
  });
});
