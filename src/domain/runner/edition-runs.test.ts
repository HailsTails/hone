import { assert, describe, expect, it } from "vitest";

import { repoPathOf } from "../repository/repo-path-of.ts";
import { createEdition } from "../rule-set/create-edition.ts";
import type { SourceCase } from "../rule-set/rule-set-types.ts";
import { casesByEdition } from "./edition-runs.ts";

const UNSTATED: SourceCase = {
  name: "if statement",
  fileName: repoPathOf("a.test.ts"),
  source: "if (x) {}\n",
  expectedLines: [1],
};
const FIRST = {
  name: "plain",
  fileName: repoPathOf("b.test.ts"),
  source: "expect(1).toBe(1);\n",
  expectedLines: [],
} satisfies Omit<SourceCase, "edition">;
const LATER = {
  name: "nullish",
  fileName: repoPathOf("c.test.ts"),
  source: "a ?? b;\n",
  expectedLines: [1],
} satisfies Omit<SourceCase, "edition">;

describe("casesByEdition", () => {
  it("runs every case under the default edition when no case names another", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const firstCase: SourceCase = { ...FIRST, edition: first.value };

    const runs = casesByEdition({ defaultEdition: first.value, cases: [UNSTATED, firstCase] });

    expect(runs).toEqual([{ edition: first.value, cases: [UNSTATED, firstCase] }]);
  });

  it("runs each named edition's cases apart, the default edition first", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const firstCase: SourceCase = { ...FIRST, edition: first.value };
    const laterCase: SourceCase = { ...LATER, edition: second.value };

    const runs = casesByEdition({
      defaultEdition: first.value,
      cases: [laterCase, UNSTATED, firstCase],
    });

    expect(runs).toEqual([
      { edition: first.value, cases: [UNSTATED, firstCase] },
      { edition: second.value, cases: [laterCase] },
    ]);
  });

  it("runs nothing under the default edition when every case names another", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const laterCase: SourceCase = { ...LATER, edition: second.value };

    const runs = casesByEdition({ defaultEdition: first.value, cases: [laterCase] });

    expect(runs).toEqual([{ edition: second.value, cases: [laterCase] }]);
  });
});
