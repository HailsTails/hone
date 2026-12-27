import { assert, describe, expect, it, vi } from "vitest";

import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { BaseComparability, ChangesSinceBase } from "../../ports/base-reads.ts";
import { createForfeitureTouchedSet } from "./forfeiture-touched-set.ts";

const ORDER_FILE = "src/orders/charge-order.ts";

const MOVED_BASKET = "src/basket/basket.ts";

const BASKET = "src/basket.ts";

describe("the change a run measures to assess forfeiture, by the forfeiture setting", () => {
  it("measures the files changed since the base", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([ORDER_FILE]) });
  });

  it("leaves out a file only moved since the base, keeping one moved and edited", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const moved = createRepoPath(MOVED_BASKET);
    assert(moved.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const base = createRepoPath("src/charge-order.ts");
    assert(base.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([moved.value, order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: {
        measured: "yes",
        renamed: new Map([
          [moved.value, { basePath: basket.value, content: "unchanged" }],
          [order.value, { basePath: base.value, content: "edited" }],
        ]),
      },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([ORDER_FILE]) });
  });

  it("is unmeasured, carrying git's message, when the renames since the base are unmeasured", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "git diff",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        },
      },
    });

    expect(touched).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "origin/main",
        failure: {
          kind: "git-failed",
          command: "git diff",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
        },
      },
    });
  });

  it("is unmeasured as the changes are when the changes since the base are unmeasured", () => {
    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi
        .fn<() => ChangesSinceBase>()
        .mockReturnValue({ measured: "no", base: { state: "not-given" } }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("pins the landing at the base commit, after dropping an unchanged move", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const moved = createRepoPath(MOVED_BASKET);
    assert(moved.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "no-new-findings" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([moved.value, order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: {
        measured: "yes",
        renamed: new Map([[moved.value, { basePath: basket.value, content: "unchanged" }]]),
      },
    });

    expect(touched).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([ORDER_FILE]),
      landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
    });
  });

  it("is left to a later change when the base holds no hone.config.json, after reading the changes", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi
        .fn<() => BaseComparability>()
        .mockReturnValue({ comparable: "no", touched: { measured: "later-change" } }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "later-change" });
  });

  it("measures a landing without asking whether its base holds hone.config.json, so the landing comparison judges it", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");
    const comparability = vi.fn<() => BaseComparability>();

    const touched = createForfeitureTouchedSet({
      scope: { forfeiture: "no-new-findings" },
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([order.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability,
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({ touched, asked: comparability.mock.calls }).toEqual({
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([ORDER_FILE]),
        landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
      },
      asked: [],
    });
  });
});
