import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readBaseComparability } from "./base-comparability.ts";

describe("whether a base holds records a run can compare its debt with", () => {
  it("is comparable when the base holds the settings file it is handed, asking git for that file at the base commit", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } });

    const comparability = readBaseComparability({
      repoRoot: shop.value,
      commit: baseCommit.value,
      settingsFile: settingsFile.value,
      git: { textInBase },
    });

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: { comparable: "yes" },
      asked: [
        [
          {
            repoRoot: "/work/shop",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });

  it("leaves the touched set to a later change when the base holds no hone.config.json", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");

    const comparability = readBaseComparability({
      repoRoot: shop.value,
      commit: baseCommit.value,
      settingsFile: settingsFile.value,
      git: {
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
      },
    });

    expect(comparability).toEqual({
      comparable: "no",
      touched: { measured: "later-change" },
    });
  });

  it("is not comparable, naming the base commit and git's first line, when git cannot read the base", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");

    const comparability = readBaseComparability({
      repoRoot: shop.value,
      commit: baseCommit.value,
      settingsFile: settingsFile.value,
      git: {
        textInBase: vi.fn<GitPort["textInBase"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: {
              kind: "parser-text",
              parser: "git",
              text: "fatal: not a tree object\nusage: git ls-tree",
            },
          },
        }),
      },
    });

    expect(comparability).toEqual({
      comparable: "no",
      touched: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: {
              kind: "parser-text",
              parser: "git",
              text: "fatal: not a tree object\nusage: git ls-tree",
            },
          },
        },
      },
    });
  });
});
