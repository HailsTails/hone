import { describe, expect, it } from "vitest";

import { createConformBatches } from "./conform-batches.ts";

describe("createConformBatches", () => {
  it("puts every check in one batch when no two share a key", () => {
    const checks = [{ key: "a" }, { key: "b" }, { key: "c" }];

    const batches = createConformBatches({ checks, key: (check) => check.key });

    expect(batches).toEqual([[{ key: "a" }, { key: "b" }, { key: "c" }]]);
  });

  it("opens a new batch for an check whose key every open batch already holds", () => {
    const checks = [
      { key: "a", at: 1 },
      { key: "a", at: 2 },
      { key: "b", at: 3 },
      { key: "a", at: 4 },
      { key: "b", at: 5 },
    ];

    const batches = createConformBatches({ checks, key: (check) => check.key });

    expect(batches).toEqual([
      [
        { key: "a", at: 1 },
        { key: "b", at: 3 },
      ],
      [
        { key: "a", at: 2 },
        { key: "b", at: 5 },
      ],
      [{ key: "a", at: 4 }],
    ]);
  });

  it("writes no batch for no checks", () => {
    const checks: readonly { readonly key: string }[] = [];

    const batches = createConformBatches({ checks, key: (check) => check.key });

    expect(batches).toEqual([]);
  });
});
