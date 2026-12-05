import { describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { touchedSetUnder } from "./forfeiture-touched-set.ts";

const REPO_ROOT = absoluteRootOf("/work/shop");

const ORDER_FILE = repoPathOf("src/orders/charge-order.ts");

const MOVED_BASKET = repoPathOf("src/basket/basket.ts");

const BASKET = repoPathOf("src/basket.ts");

describe("the change a run measures to assess forfeiture, by the forfeiture setting", () => {
  it("measures the files changed since the base when the run assesses forfeiture", () => {
    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [ORDER_FILE] });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } });

    const touched = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: { changedSince, textInBase },
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({
      touched,
      changedSince: changedSince.mock.calls,
      textInBase: textInBase.mock.calls,
    }).toEqual({
      touched: { measured: "yes", paths: new Set([ORDER_FILE]) },
      changedSince: [
        [{ repoRoot: REPO_ROOT, baseRevision: "origin/main", baseScope: "merge-base" }],
      ],
      textInBase: [
        [
          {
            repoRoot: REPO_ROOT,
            baseRevision: "origin/main",
            file: repoPathOf("hone.config.json"),
          },
        ],
      ],
    });
  });

  it("is left to a later change, naming the base, when the base holds no hone.config.json", () => {
    const touched = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        changedSince: vi
          .fn<GitPort["changedSince"]>()
          .mockReturnValue({ outcome: "ok", value: [ORDER_FILE] }),
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
      },
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "later-change" });
  });

  it("measures nothing when another run assesses forfeiture", () => {
    const changedSince = vi.fn<GitPort["changedSince"]>();
    const textInBase = vi.fn<GitPort["textInBase"]>();

    const touched = touchedSetUnder({
      baseScope: "elsewhere",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: { changedSince, textInBase },
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({
      touched,
      changedSince: changedSince.mock.calls,
      textInBase: textInBase.mock.calls,
    }).toEqual({ touched: { measured: "elsewhere" }, changedSince: [], textInBase: [] });
  });

  it("leaves out a file only moved since the base, keeping one moved and edited", () => {
    const touched = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        changedSince: vi
          .fn<GitPort["changedSince"]>()
          .mockReturnValue({ outcome: "ok", value: [MOVED_BASKET, ORDER_FILE] }),
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } }),
      },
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
    const touched = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        changedSince: vi
          .fn<GitPort["changedSince"]>()
          .mockReturnValue({ outcome: "ok", value: [ORDER_FILE] }),
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } }),
      },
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

  it("is unmeasured with no base revision given, whatever the renames, without reading the base", () => {
    const textInBase = vi.fn<GitPort["textInBase"]>();

    const touched = touchedSetUnder({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: undefined,
      git: { changedSince: vi.fn<GitPort["changedSince"]>(), textInBase },
      renamed: { measured: "no", base: { state: "not-given" } },
    });

    expect({ touched, textInBase: textInBase.mock.calls }).toEqual({
      touched: { measured: "no", base: { state: "not-given" } },
      textInBase: [],
    });
  });
});

it("keeps the verified landing after dropping an unchanged move", () => {
  const touched = touchedSetUnder({
    repoRoot: REPO_ROOT,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
    git: {
      changedSince: vi
        .fn<GitPort["changedSince"]>()
        .mockReturnValue({ outcome: "ok", value: [MOVED_BASKET, ORDER_FILE] }),
      textInBase: vi
        .fn<GitPort["textInBase"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } }),
    },
    renamed: {
      measured: "yes",
      renamed: new Map([[MOVED_BASKET, { basePath: BASKET, content: "unchanged" }]]),
    },
  });

  expect(touched).toEqual({
    measured: "pinned-ancestor",
    paths: new Set([ORDER_FILE]),
    landingRevision: "pinned",
  });
});

it("measures a landing whose revision holds no hone.config.json, without reading it, so the landing comparison judges it", () => {
  const textInBase = vi
    .fn<GitPort["textInBase"]>()
    .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });

  const touched = touchedSetUnder({
    repoRoot: REPO_ROOT,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
    git: {
      changedSince: vi
        .fn<GitPort["changedSince"]>()
        .mockReturnValue({ outcome: "ok", value: [ORDER_FILE] }),
      textInBase,
    },
    renamed: { measured: "yes", renamed: new Map() },
  });

  expect({ touched, textInBase: textInBase.mock.calls }).toEqual({
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER_FILE]),
      landingRevision: "pinned",
    },
    textInBase: [],
  });
});
