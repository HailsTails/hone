import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "./repo-path.ts";
import { baseJudgementOf, type TouchedSet, withoutPureMoves } from "./touched-set.ts";

const A = "a.ts";

const MOVED = "src/moved/b.ts";

const EDITED = "src/edited/c.ts";

describe("baseJudgementOf", () => {
  it("judges what needs the base in-this-run for a touched set measured against a base", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const touched: TouchedSet = { measured: "yes", paths: new Set([a.value]) };

    const baseJudgement = baseJudgementOf({ touched });

    expect(baseJudgement).toBe("in-this-run");
  });

  it.each<{
    readonly name: string;
    readonly touched: TouchedSet;
    readonly judgement: "in-this-run" | "left-to-another-run";
  }>([
    {
      name: "a touched set that could not be measured",
      touched: { measured: "no", base: { state: "not-given" } },
      judgement: "in-this-run",
    },
    {
      name: "a touched set left to another run",
      touched: { measured: "elsewhere" },
      judgement: "left-to-another-run",
    },
  ])("judges what needs the base $judgement for $name", ({ touched, judgement }) => {
    const baseJudgement = baseJudgementOf({ touched });

    expect(baseJudgement).toBe(judgement);
  });
});

describe("withoutPureMoves", () => {
  it("keeps the landing evidence and edits while dropping unchanged moves", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const moved = createRepoPath(MOVED);
    assert(moved.outcome === "ok");
    const edited = createRepoPath(EDITED);
    assert(edited.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const cFile = createRepoPath("src/c.ts");
    assert(cFile.outcome === "ok");

    const kept = withoutPureMoves({
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([a.value, moved.value, edited.value]),
        landingRevision: "pinned",
      },
      renamed: new Map([
        [moved.value, { basePath: bFile.value, content: "unchanged" }],
        [edited.value, { basePath: cFile.value, content: "edited" }],
      ]),
    });

    expect(kept).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([a.value, edited.value]),
      landingRevision: "pinned",
    });
  });

  it("keeps a touched set that was not measured as it is", () => {
    const moved = createRepoPath(MOVED);
    assert(moved.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");

    const kept = withoutPureMoves({
      touched: { measured: "no", base: { state: "not-given" } },
      renamed: new Map([[moved.value, { basePath: bFile.value, content: "unchanged" }]]),
    });

    expect(kept).toEqual({ measured: "no", base: { state: "not-given" } });
  });
});
