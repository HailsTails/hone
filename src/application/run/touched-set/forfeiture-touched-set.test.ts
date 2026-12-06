import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { touchedSetUnder } from "./forfeiture-touched-set.ts";

const REPO_ROOT = absoluteRootOf("/work/shop");

const ORDER_FILE = "src/orders/charge-order.ts";

const MOVED_BASKET = "src/basket/basket.ts";

const BASKET = "src/basket.ts";

describe("the change a run measures to assess forfeiture, by the forfeiture setting", () => {
  it("measures the files changed since the base when the run assesses forfeiture", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [orderFile.value] });
    const touchedSetUnderd = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: { changedSince },
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSetUnderd).toEqual({ measured: "yes", paths: new Set([orderFile.value]) });
    expect(changedSince).toHaveBeenCalledWith({
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      baseScope: "merge-base",
    });
  });

  it("measures nothing when another run assesses forfeiture", () => {
    const changedSince = vi.fn<GitPort["changedSince"]>();
    const touchedSetUnderd = touchedSetUnder({
      baseScope: "elsewhere",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: { changedSince },
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSetUnderd).toEqual({ measured: "elsewhere" });
    expect(changedSince).not.toHaveBeenCalled();
  });

  it("leaves out a file only moved since the base, keeping one moved and edited", () => {
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const chargeOrderFile = createRepoPath("src/charge-order.ts");
    assert(chargeOrderFile.outcome === "ok");

    const touchedSetUnderd = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        changedSince: vi
          .fn<GitPort["changedSince"]>()
          .mockReturnValue({ outcome: "ok", value: [movedBasket.value, orderFile.value] }),
      },
      renamed: {
        measured: "yes",
        renamed: new Map([
          [movedBasket.value, { basePath: basket.value, content: "unchanged" }],
          [orderFile.value, { basePath: chargeOrderFile.value, content: "edited" }],
        ]),
      },
    });

    expect(touchedSetUnderd).toEqual({ measured: "yes", paths: new Set([orderFile.value]) });
  });

  it("is unmeasured, carrying git's message, when the renames since the base are unmeasured", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const touchedSetUnderd = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        changedSince: vi
          .fn<GitPort["changedSince"]>()
          .mockReturnValue({ outcome: "ok", value: [orderFile.value] }),
      },
      renamed: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
      },
    });

    expect(touchedSetUnderd).toEqual({
      measured: "no",
      base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
    });
  });

  it("is unmeasured with no base revision given, whatever the renames", () => {
    const touchedSetUnderd = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: undefined,
      git: { changedSince: vi.fn<GitPort["changedSince"]>() },
      renamed: { measured: "no", base: { state: "not-given" } },
    });

    expect(touchedSetUnderd).toEqual({ measured: "no", base: { state: "not-given" } });
  });
});

it("keeps the verified landing after dropping an unchanged move", () => {
  const movedBasket = createRepoPath(MOVED_BASKET);
  assert(movedBasket.outcome === "ok");
  const orderFile = createRepoPath(ORDER_FILE);
  assert(orderFile.outcome === "ok");
  const basket = createRepoPath(BASKET);
  assert(basket.outcome === "ok");

  const touched = touchedSetUnder({
    repoRoot: REPO_ROOT,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
    git: {
      changedSince: vi
        .fn<GitPort["changedSince"]>()
        .mockReturnValue({ outcome: "ok", value: [movedBasket.value, orderFile.value] }),
    },
    renamed: {
      measured: "yes",
      renamed: new Map([[movedBasket.value, { basePath: basket.value, content: "unchanged" }]]),
    },
  });

  expect(touched).toEqual({
    measured: "pinned-ancestor",
    paths: new Set([orderFile.value]),
    landingRevision: "pinned",
  });
});
