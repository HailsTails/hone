import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readRenamedSinceBase } from "./renamed-since-base.ts";

describe("readRenamedSinceBase", () => {
  it("gives the renames git saw since the commit given", () => {
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const renamedSince = vi.fn<GitPort["renamedSince"]>().mockReturnValue({
      outcome: "ok",
      value: new Map([
        [
          repoPathOf("src/cart.ts"),
          { basePath: repoPathOf("src/basket.ts"), content: "unchanged" },
        ],
      ]),
    });

    const renamed = readRenamedSinceBase({
      repoRoot: absoluteRootOf("/repo"),
      since: sinceCommit.value,
      git: { renamedSince },
    });

    expect({ renamed, asked: renamedSince.mock.calls }).toEqual({
      renamed: {
        measured: "yes",
        renamed: new Map([
          [
            repoPathOf("src/cart.ts"),
            { basePath: repoPathOf("src/basket.ts"), content: "unchanged" },
          ],
        ]),
      },
      asked: [
        [
          {
            repoRoot: absoluteRootOf("/repo"),
            since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          },
        ],
      ],
    });
  });

  it("leaves the base unmeasured, naming the commit and carrying git's message, when git cannot list the renames", () => {
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const renamed = readRenamedSinceBase({
      repoRoot: absoluteRootOf("/repo"),
      since: sinceCommit.value,
      git: {
        renamedSince: vi.fn<GitPort["renamedSince"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git diff", detail: "fatal: bad object" },
        }),
      },
    });

    expect(renamed).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        gitMessage: "fatal: bad object",
      },
    });
  });
});
