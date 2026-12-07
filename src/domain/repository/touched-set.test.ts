import { assert, describe, expect, it } from "vitest";

import { createCommit } from "./commit.ts";
import { createRepoPath } from "./repo-path.ts";
import {
  type BaseJudgement,
  mapTouchedSetToBaseJudgement,
  type TouchedSet,
  createTouchedSetWithoutPureMoves,
} from "./touched-set.ts";

const A = "a.ts";

const MOVED = "src/moved/b.ts";

const EDITED = "src/edited/c.ts";

describe("mapTouchedSetToBaseJudgement", () => {
  it("judges what needs the base in-this-run for a touched set measured against a base", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const touched: TouchedSet = { measured: "yes", paths: new Set([a.value]) };

    const judged = mapTouchedSetToBaseJudgement({ touched });

    expect(judged).toBe("in-this-run");
  });

  it.each<{
    readonly name: string;
    readonly touched: TouchedSet;
    readonly judgement: BaseJudgement;
  }>([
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

    const changes = createTouchedSetWithoutPureMoves({
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([a.value, moved.value, edited.value]),
        landingRevision: landingRevisionCommit.value,
      },
      renamed: new Map([
        [moved.value, { basePath: bFile.value, content: "unchanged" }],
        [edited.value, { basePath: cFile.value, content: "edited" }],
      ]),
    });

    expect(changes).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([a.value, edited.value]),
      landingRevision: landingRevisionCommit.value,
    });
  });

  it("keeps a touched set that was not measured as it is", () => {
    const moved = createRepoPath(MOVED);
    assert(moved.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");

    const changes = createTouchedSetWithoutPureMoves({
      touched: { measured: "no", base: { state: "not-given" } },
      renamed: new Map([[moved.value, { basePath: bFile.value, content: "unchanged" }]]),
    });

    expect(changes).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("keeps a touched set left to a later change as it is", () => {
    const moved = createRepoPath(MOVED);
    assert(moved.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");

    const touched = createTouchedSetWithoutPureMoves({
      touched: { measured: "later-change" },
      renamed: new Map([[moved.value, { basePath: bFile.value, content: "unchanged" }]]),
    });

    expect(touched).toEqual({ measured: "later-change" });
  });
});
