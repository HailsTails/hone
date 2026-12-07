import { assert, describe, expect, it } from "vitest";

import { createCommit } from "./commit.ts";
import { repoPathOf } from "./repo-path-of.ts";
import {
  type BaseJudgement,
  mapTouchedSetToBaseJudgement,
  type TouchedSet,
  createTouchedSetWithoutPureMoves,
} from "./touched-set.ts";

const A = repoPathOf("a.ts");

const MOVED = repoPathOf("src/moved/b.ts");

const EDITED = repoPathOf("src/edited/c.ts");

describe("mapTouchedSetToBaseJudgement", () => {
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
    const judged = mapTouchedSetToBaseJudgement({ touched });

    expect(judged).toBe(judgement);
  });
});

describe("createTouchedSetWithoutPureMoves", () => {
  it("keeps the landing evidence and edits while dropping unchanged moves", () => {
    const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingRevisionCommit.outcome === "ok");

    const changes = createTouchedSetWithoutPureMoves({
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([A, MOVED, EDITED]),
        landingRevision: landingRevisionCommit.value,
      },
      renamed: new Map([
        [MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }],
        [EDITED, { basePath: repoPathOf("src/c.ts"), content: "edited" }],
      ]),
    });

    expect(changes).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([A, EDITED]),
      landingRevision: landingRevisionCommit.value,
    });
  });

  it("keeps a touched set that was not measured as it is", () => {
    const changes = createTouchedSetWithoutPureMoves({
      touched: { measured: "no", base: { state: "not-given" } },
      renamed: new Map([[MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }]]),
    });

    expect(changes).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("keeps a touched set left to a later change as it is", () => {
    const touched = createTouchedSetWithoutPureMoves({
      touched: { measured: "later-change" },
      renamed: new Map([[MOVED, { basePath: repoPathOf("src/b.ts"), content: "unchanged" }]]),
    });

    expect(touched).toEqual({ measured: "later-change" });
  });
});
