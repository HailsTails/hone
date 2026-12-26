import { afterEach, describe, expect, it, vi } from "vitest";

import { createBatchBudget, createOxlintBatches } from "./oxlint-batches.ts";
import * as command from "./oxlint-command.ts";

afterEach(() => vi.restoreAllMocks());

describe("createBatchBudget", () => {
  it("starts a Windows launch at the cost of its longest prefix", () => {
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("win32");
    vi.spyOn(command, "measureWindowsOxlintPrefix")
      .mockReturnValueOnce(120)
      .mockReturnValueOnce(80);

    const budget = createBatchBudget({ cli: "oxlint", prefixes: [["--list-files"], ["--"]] });

    expect(budget).toEqual({
      initialCost: 120,
      limit: 30_000,
      measureOperand: expect.any(Function),
    });
  });

  it("starts a POSIX launch with its whole argument budget", () => {
    vi.spyOn(command, "readOxlintLaunchPlatform").mockReturnValue("linux");

    const budget = createBatchBudget({ cli: "oxlint", prefixes: [["--"]] });

    expect(budget).toEqual({
      initialCost: 0,
      limit: 262_144,
      measureOperand: expect.any(Function),
    });
  });
});

describe("createOxlintBatches", () => {
  it("starts a new batch at the source that would pass the limit", () => {
    const first = { fileName: "a.ts" };
    const second = { fileName: "b.ts" };
    const third = { fileName: "c.ts" };

    const batches = createOxlintBatches({
      sources: [first, second, third],
      budget: { initialCost: 1, limit: 9, measureOperand: ({ length }) => length },
    });

    expect(batches).toEqual([
      { offset: 0, sources: [first, second] },
      { offset: 2, sources: [third] },
    ]);
  });
});
