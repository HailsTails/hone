import { assert, describe, expect, it } from "vitest";

import { createCommit } from "./commit.ts";
import { mapCommitsToLastThreeChanges } from "./last-three-changes.ts";
import { createRepoPath } from "./repo-path.ts";

describe("mapCommitsToLastThreeChanges", () => {
  it("gives a module's three newest changes, newest first, passing over commits that leave it alone", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const middle = createCommit("2222222222222222222222222222222222222222");
    const unrelated = createCommit("4444444444444444444444444444444444444444");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const first = createCommit("5555555555555555555555555555555555555555");
    const pack = createRepoPath("src/pack.ts");
    const build = createRepoPath("src/build.ts");
    assert(newest.outcome === "ok" && middle.outcome === "ok" && unrelated.outcome === "ok");
    assert(oldest.outcome === "ok" && first.outcome === "ok");
    assert(pack.outcome === "ok" && build.outcome === "ok");

    const lastThreeChanges = mapCommitsToLastThreeChanges({
      commits: [
        { commit: newest.value, changes: [{ kind: "changed", path: pack.value }] },
        { commit: middle.value, changes: [{ kind: "changed", path: pack.value }] },
        { commit: unrelated.value, changes: [{ kind: "changed", path: build.value }] },
        { commit: oldest.value, changes: [{ kind: "changed", path: pack.value }] },
        { commit: first.value, changes: [{ kind: "changed", path: pack.value }] },
      ],
      modules: [pack.value],
    });

    expect(lastThreeChanges).toEqual(
      new Map([
        [
          pack.value,
          {
            judged: "three-changes",
            changes: [
              { commit: newest.value, path: pack.value },
              { commit: middle.value, path: pack.value },
              { commit: oldest.value, path: pack.value },
            ],
          },
        ],
      ]),
    );
  });

  it("follows a renamed module back to the path its older changes were made at", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const renaming = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const basket = createRepoPath("src/basket.ts");
    const cart = createRepoPath("src/cart.ts");
    assert(newest.outcome === "ok" && renaming.outcome === "ok" && oldest.outcome === "ok");
    assert(basket.outcome === "ok" && cart.outcome === "ok");

    const lastThreeChanges = mapCommitsToLastThreeChanges({
      commits: [
        { commit: newest.value, changes: [{ kind: "changed", path: basket.value }] },
        {
          commit: renaming.value,
          changes: [{ kind: "renamed", from: cart.value, to: basket.value }],
        },
        { commit: oldest.value, changes: [{ kind: "changed", path: cart.value }] },
      ],
      modules: [basket.value],
    });

    expect(lastThreeChanges).toEqual(
      new Map([
        [
          basket.value,
          {
            judged: "three-changes",
            changes: [
              { commit: newest.value, path: basket.value },
              { commit: renaming.value, path: basket.value },
              { commit: oldest.value, path: cart.value },
            ],
          },
        ],
      ]),
    );
  });

  it("leaves a module with fewer than three changes unjudged", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const pack = createRepoPath("src/pack.ts");
    assert(newest.outcome === "ok" && oldest.outcome === "ok");
    assert(pack.outcome === "ok");

    const lastThreeChanges = mapCommitsToLastThreeChanges({
      commits: [
        { commit: newest.value, changes: [{ kind: "changed", path: pack.value }] },
        { commit: oldest.value, changes: [{ kind: "changed", path: pack.value }] },
      ],
      modules: [pack.value],
    });

    expect(lastThreeChanges).toEqual(new Map([[pack.value, { judged: "fewer-changes" }]]));
  });
});
