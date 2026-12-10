import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../../../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { mapHistoriesToChangedTogether } from "./changed-together.ts";

describe("mapHistoriesToChangedTogether", () => {
  it("finds two modules whose last three changes are the same commits, each adding a common line, naming the other and the commits", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const middle = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const pack = createRepoPath("src/pack.ts");
    const build = createRepoPath("src/build.ts");
    assert(newest.outcome === "ok" && middle.outcome === "ok" && oldest.outcome === "ok");
    assert(pack.outcome === "ok" && build.outcome === "ok");

    const changedTogether = mapHistoriesToChangedTogether({
      histories: [
        {
          module: pack.value,
          changes: [
            { commit: newest.value, edits: ["const ports = createPorts();", "run(ports);"] },
            { commit: middle.value, edits: ["commands: createCommands(),"] },
            { commit: oldest.value, edits: ["scratch: createScratch(),"] },
          ],
        },
        {
          module: build.value,
          changes: [
            { commit: newest.value, edits: ["const ports = createPorts();"] },
            { commit: middle.value, edits: ["commands: createCommands(),", "build(commands);"] },
            { commit: oldest.value, edits: ["scratch: createScratch(),"] },
          ],
        },
      ],
    });

    expect(changedTogether).toEqual([
      {
        module: pack.value,
        partners: [build.value],
        commits: [newest.value, middle.value, oldest.value],
      },
      {
        module: build.value,
        partners: [pack.value],
        commits: [newest.value, middle.value, oldest.value],
      },
    ]);
  });

  it("finds nothing when one of the three shared changes adds no common line", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const middle = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const port = createRepoPath("src/application/clock-port.ts");
    const adapter = createRepoPath("src/infrastructure/clock-adapter.ts");
    assert(newest.outcome === "ok" && middle.outcome === "ok" && oldest.outcome === "ok");
    assert(port.outcome === "ok" && adapter.outcome === "ok");

    const changedTogether = mapHistoriesToChangedTogether({
      histories: [
        {
          module: port.value,
          changes: [
            { commit: newest.value, edits: ["readonly now: () => Instant;"] },
            { commit: middle.value, edits: ["readonly zone: Zone;"] },
            { commit: oldest.value, edits: ["readonly today: () => Day;"] },
          ],
        },
        {
          module: adapter.value,
          changes: [
            { commit: newest.value, edits: ["now: () => createInstant(Date.now()),"] },
            { commit: middle.value, edits: ["readonly zone: Zone;"] },
            { commit: oldest.value, edits: ["readonly today: () => Day;"] },
          ],
        },
      ],
    });

    expect(changedTogether).toEqual([]);
  });

  it("finds nothing when the modules' last three changes are not the same commits", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const middle = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const lone = createCommit("4444444444444444444444444444444444444444");
    const pack = createRepoPath("src/pack.ts");
    const build = createRepoPath("src/build.ts");
    assert(newest.outcome === "ok" && middle.outcome === "ok" && oldest.outcome === "ok");
    assert(lone.outcome === "ok" && pack.outcome === "ok" && build.outcome === "ok");

    const changedTogether = mapHistoriesToChangedTogether({
      histories: [
        {
          module: pack.value,
          changes: [
            { commit: lone.value, edits: ["const ports = createPorts();"] },
            { commit: newest.value, edits: ["const ports = createPorts();"] },
            { commit: middle.value, edits: ["commands: createCommands(),"] },
          ],
        },
        {
          module: build.value,
          changes: [
            { commit: newest.value, edits: ["const ports = createPorts();"] },
            { commit: middle.value, edits: ["commands: createCommands(),"] },
            { commit: oldest.value, edits: ["scratch: createScratch(),"] },
          ],
        },
      ],
    });

    expect(changedTogether).toEqual([]);
  });

  it("names only the modules each one shares an edit with in every change, among modules with the same commits", () => {
    const newest = createCommit("1111111111111111111111111111111111111111");
    const middle = createCommit("2222222222222222222222222222222222222222");
    const oldest = createCommit("3333333333333333333333333333333333333333");
    const library = createRepoPath("src/sync-library.ts");
    const wishlist = createRepoPath("src/sync-wishlist.ts");
    const vibes = createRepoPath("src/vibes.ts");
    assert(newest.outcome === "ok" && middle.outcome === "ok" && oldest.outcome === "ok");
    assert(library.outcome === "ok" && wishlist.outcome === "ok" && vibes.outcome === "ok");

    const changedTogether = mapHistoriesToChangedTogether({
      histories: [
        {
          module: library.value,
          changes: [
            { commit: newest.value, edits: ['case "conflict":'] },
            { commit: middle.value, edits: ["const now = clock.now();"] },
            { commit: oldest.value, edits: ["matched: count(outcomes),"] },
          ],
        },
        {
          module: wishlist.value,
          changes: [
            { commit: newest.value, edits: ['case "conflict":'] },
            { commit: middle.value, edits: ["const now = clock.now();"] },
            { commit: oldest.value, edits: ["matched: count(outcomes),"] },
          ],
        },
        {
          module: vibes.value,
          changes: [
            { commit: newest.value, edits: ['case "conflict":'] },
            { commit: middle.value, edits: ["readonly tags: readonly Tag[];"] },
            { commit: oldest.value, edits: ["matched: count(outcomes),"] },
          ],
        },
      ],
    });

    expect(changedTogether).toEqual([
      {
        module: library.value,
        partners: [wishlist.value],
        commits: [newest.value, middle.value, oldest.value],
      },
      {
        module: wishlist.value,
        partners: [library.value],
        commits: [newest.value, middle.value, oldest.value],
      },
    ]);
  });
});
