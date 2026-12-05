import { describe, expect, it } from "vitest";

import { repoPathOf } from "./repo-path-of.ts";
import {
  type BaseJudgement,
  baseJudgementOf,
  type TouchedSet,
  withoutPureMoves,
} from "./touched-set.ts";

const A = repoPathOf("a.ts");

const MOVED = repoPathOf("src/moved/b.ts");

const EDITED = repoPathOf("src/edited/c.ts");

describe("baseJudgementOf", () => {
  it.each<{
    readonly name: string;
    readonly touched: TouchedSet;
    readonly judgement: BaseJudgement;
  }>([
    {
      name: "a touched set measured against a base",
      touched: { measured: "yes", paths: new Set([A]) },
      judgement: "in-this-run",
    },
    {
      name: "a touched set that could not be measured",
      touched: { measured: "no", base: { state: "not-given" } },
      judgement: "in-this-run",
    },
    {
      name: "a touched set whose base git could not read",
      touched: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
      },
      judgement: "in-this-run",
    },
    {
      name: "a touched set left to a later change",
      touched: { measured: "later-change" },
      judgement: "left-to-a-later-change",
    },
    {
      name: "a touched set left to another run",
      touched: { measured: "elsewhere" },
      judgement: "left-to-another-run",
    },
  ])("judges what needs the base $judgement for $name", ({ touched, judgement }) => {
    const judged = baseJudgementOf({ touched });

    expect(judged).toBe(judgement);
  });
});

describe("withoutPureMoves", () => {
  it("keeps the landing evidence and edits while dropping unchanged moves", () => {
    const kept = withoutPureMoves({
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([A, MOVED, EDITED]),
        landingRevision: "pinned",
      },
      renamed: new Map([
        [MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }],
        [EDITED, { basePath: repoPathOf("src/c.ts"), content: "edited" }],
      ]),
    });

    expect(kept).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([A, EDITED]),
      landingRevision: "pinned",
    });
  });

  it("keeps a touched set that was not measured as it is", () => {
    const kept = withoutPureMoves({
      touched: { measured: "no", base: { state: "not-given" } },
      renamed: new Map([[MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }]]),
    });

    expect(kept).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("keeps a touched set left to a later change as it is", () => {
    const touched = withoutPureMoves({
      touched: { measured: "later-change" },
      renamed: new Map([[MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }]]),
    });

    expect(touched).toEqual({ measured: "later-change" });
  });
});
