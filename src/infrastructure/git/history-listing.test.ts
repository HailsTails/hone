import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../../domain/repository/commit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapLogToHistoryCommits } from "./history-listing.ts";

const NEWEST = "1111111111111111111111111111111111111111";

const OLDEST = "3333333333333333333333333333333333333333";

describe("mapLogToHistoryCommits", () => {
  it("reads each commit's changed and renamed paths, newest first, keeping a commit that changed nothing", () => {
    const newest = createCommit(NEWEST);
    const empty = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit(OLDEST);
    const pack = createRepoPath("src/pack.ts");
    const basket = createRepoPath("src/basket.ts");
    const cart = createRepoPath("src/cart.ts");
    const copy = createRepoPath("src/copy.ts");
    assert(newest.outcome === "ok");
    assert(empty.outcome === "ok");
    assert(oldest.outcome === "ok");
    assert(pack.outcome === "ok");
    assert(basket.outcome === "ok");
    assert(cart.outcome === "ok");
    assert(copy.outcome === "ok");

    const commits = mapLogToHistoryCommits({
      stdout: `commit ${NEWEST}\0\nM\0src/pack.ts\0R087\0src/cart.ts\0src/basket.ts\0commit ${empty.value}\0commit ${OLDEST}\0\nA\0src/cart.ts\0C100\0src/pack.ts\0src/copy.ts\0`,
    });

    expect(commits).toEqual({
      outcome: "ok",
      value: [
        {
          commit: newest.value,
          changes: [
            { kind: "changed", path: pack.value },
            { kind: "renamed", from: cart.value, to: basket.value },
          ],
        },
        { commit: empty.value, changes: [] },
        {
          commit: oldest.value,
          changes: [
            { kind: "changed", path: cart.value },
            { kind: "changed", path: copy.value },
          ],
        },
      ],
    });
  });

  it("refuses a listing cut off inside an entry", () => {
    const stdout = `commit ${NEWEST}\0\nM\0src/pack.ts`;

    const commits = mapLogToHistoryCommits({ stdout });

    expect(commits.outcome).toBe("failed");
  });

  it("refuses a path that is not a repo path", () => {
    const stdout = `commit ${NEWEST}\0\nM\0../outside.ts\0`;

    const commits = mapLogToHistoryCommits({ stdout });

    expect(commits.outcome).toBe("failed");
  });

  it("refuses a change listed before any commit", () => {
    const stdout = `M\0src/pack.ts\0commit ${OLDEST}\0`;

    const commits = mapLogToHistoryCommits({ stdout });

    expect(commits.outcome).toBe("failed");
  });
});
