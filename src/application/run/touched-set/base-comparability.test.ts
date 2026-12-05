import { describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readBaseComparability } from "./base-comparability.ts";

const REPO_ROOT = absoluteRootOf("/work/shop");

describe("whether a base holds records a run can compare its debt with", () => {
  it("is comparable when the base holds hone.config.json, asking git for that file at the base", () => {
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "{}" } });

    const comparability = readBaseComparability({
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: { textInBase },
    });

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: { comparable: "yes" },
      asked: [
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

  it("leaves the touched set to a later change, naming the base, when the base holds no hone.config.json", () => {
    const comparability = readBaseComparability({
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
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

  it("is not comparable, carrying git's first line, when git cannot read the base", () => {
    const comparability = readBaseComparability({
      repoRoot: REPO_ROOT,
      baseRevision: "origin/main",
      git: {
        textInBase: vi.fn<GitPort["textInBase"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            detail: "fatal: not a tree object\nusage: git ls-tree",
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
          revision: "origin/main",
          gitMessage: "fatal: not a tree object",
        },
      },
    });
  });

  it("is not comparable, without asking git, when no base revision is given", () => {
    const textInBase = vi.fn<GitPort["textInBase"]>();

    const comparability = readBaseComparability({
      repoRoot: REPO_ROOT,
      baseRevision: undefined,
      git: { textInBase },
    });

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: {
        comparable: "no",
        touched: { measured: "no", base: { state: "not-given" } },
      },
      asked: [],
    });
  });
});
