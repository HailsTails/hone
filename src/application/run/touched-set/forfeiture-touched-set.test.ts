import { assert, describe, expect, it, vi } from "vitest";

import { createCommit } from "../../../domain/repository/commit.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { ChangesSinceBase } from "../../ports/base-reads.ts";
import { createForfeitureTouchedSet } from "./forfeiture-touched-set.ts";

const ORDER_FILE = repoPathOf("src/orders/charge-order.ts");

const MOVED_BASKET = repoPathOf("src/basket/basket.ts");

const BASKET = repoPathOf("src/basket.ts");

describe("the change a run measures to assess forfeiture, by the forfeiture setting", () => {
  it("measures the files changed since the base", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([ORDER_FILE]),
        landingRevision: landingRevisionCommit.value,
      }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([ORDER_FILE]) });
  });

  it("leaves out a file only moved since the base, keeping one moved and edited", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([MOVED_BASKET, ORDER_FILE]),
        landingRevision: landingRevisionCommit.value,
      }),
      renamed: {
        measured: "yes",
        renamed: new Map([
          [MOVED_BASKET, { basePath: BASKET, content: "unchanged" }],
          [ORDER_FILE, { basePath: repoPathOf("src/charge-order.ts"), content: "edited" }],
        ]),
      },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([ORDER_FILE]) });
  });

  it("is unmeasured, carrying git's message, when the renames since the base are unmeasured", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([ORDER_FILE]),
        landingRevision: landingRevisionCommit.value,
      }),
      renamed: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
      },
    });

    expect(touched).toEqual({
      measured: "no",
      base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
    });
  });

  it("is unmeasured as the changes are when the changes since the base are unmeasured", () => {
    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi
        .fn<() => ChangesSinceBase>()
        .mockReturnValue({ measured: "no", base: { state: "not-given" } }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("pins a verified landing at the commit the records are read at, after dropping an unchanged move", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([MOVED_BASKET, ORDER_FILE]),
        landingRevision: landingRevisionCommit.value,
      }),
      renamed: {
        measured: "yes",
        renamed: new Map([[MOVED_BASKET, { basePath: BASKET, content: "unchanged" }]]),
      },
    });

    expect(touched).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([ORDER_FILE]),
      landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
    });
  });

  it("is unmeasured, naming the landing outside HEAD's history and measuring no changes", () => {
    const landingCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingCommit.outcome === "ok");
    const changes = vi.fn<() => ChangesSinceBase>();

    const touched = createForfeitureTouchedSet({
      scope: {
        forfeiture: "no-new-findings",
        landing: { kind: "outside-history", revision: landingCommit.value },
      },
      changes,
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({ touched, changes: changes.mock.calls }).toEqual({
      touched: {
        measured: "no",
        base: {
          state: "landing-outside-history",
          revision: "1234567890abcdef1234567890abcdef12345678",
        },
      },
      changes: [],
    });
  });
});
