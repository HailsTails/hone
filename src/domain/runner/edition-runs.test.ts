import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { createEdition } from "../rule-set/create-edition.ts";
import type { SourceCase } from "../rule-set/rule-set-types.ts";
import { casesByEdition } from "./edition-runs.ts";

const UNSTATED = {
  name: "if statement",
  source: "if (x) {}\n",
  expectedLines: [1],
} satisfies Omit<SourceCase, "fileName">;
const FIRST = {
  name: "plain",
  source: "expect(1).toBe(1);\n",
  expectedLines: [],
} satisfies Omit<SourceCase, "edition" | "fileName">;
const LATER = {
  name: "nullish",
  source: "a ?? b;\n",
  expectedLines: [1],
} satisfies Omit<SourceCase, "edition" | "fileName">;

describe("casesByEdition", () => {
  it("runs every case under the default edition when no case names another", () => {
    const unstatedFile = createRepoPath("a.test.ts");
    assert(unstatedFile.outcome === "ok");
    const firstFile = createRepoPath("b.test.ts");
    assert(firstFile.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const unstated: SourceCase = { ...UNSTATED, fileName: unstatedFile.value };
    const firstCase: SourceCase = { ...FIRST, fileName: firstFile.value, edition: first.value };

    const runs = casesByEdition({ defaultEdition: first.value, cases: [unstated, firstCase] });

    expect(runs).toEqual([{ edition: first.value, cases: [unstated, firstCase] }]);
  });

  it("runs each named edition's cases apart, the default edition first", () => {
    const unstatedFile = createRepoPath("a.test.ts");
    assert(unstatedFile.outcome === "ok");
    const firstFile = createRepoPath("b.test.ts");
    assert(firstFile.outcome === "ok");
    const laterFile = createRepoPath("c.test.ts");
    assert(laterFile.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const unstated: SourceCase = { ...UNSTATED, fileName: unstatedFile.value };
    const firstCase: SourceCase = { ...FIRST, fileName: firstFile.value, edition: first.value };
    const laterCase: SourceCase = { ...LATER, fileName: laterFile.value, edition: second.value };

    const runs = casesByEdition({
      defaultEdition: first.value,
      cases: [laterCase, unstated, firstCase],
    });

    expect(runs).toEqual([
      { edition: first.value, cases: [unstated, firstCase] },
      { edition: second.value, cases: [laterCase] },
    ]);
  });

  it("runs nothing under the default edition when every case names another", () => {
    const laterFile = createRepoPath("c.test.ts");
    assert(laterFile.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const laterCase: SourceCase = { ...LATER, fileName: laterFile.value, edition: second.value };

    const runs = casesByEdition({ defaultEdition: first.value, cases: [laterCase] });

    expect(runs).toEqual([{ edition: second.value, cases: [laterCase] }]);
  });
});
