import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readRenamedSinceBase } from "./renamed-since-base.ts";

describe("readRenamedSinceBase", () => {
  it("gives the renames git saw since the commit given", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");
    const paths = everyOk({
      entries: ["src/cart.ts", "src/basket.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [cart, basket] = paths.value;
    const renamedSince = vi.fn<GitPort["renamedSince"]>().mockReturnValue({
      outcome: "ok",
      value: new Map([[cart, { basePath: basket, content: "unchanged" }]]),
    });

    const renamed = readRenamedSinceBase({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
      git: { renamedSince },
    });

    expect({ renamed, asked: renamedSince.mock.calls }).toEqual({
      renamed: {
        measured: "yes",
        renamed: new Map([["src/cart.ts", { basePath: "src/basket.ts", content: "unchanged" }]]),
      },
      asked: [
        [
          {
            repoRoot: repoRoot.value,
            since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          },
        ],
      ],
    });
  });

  it("leaves the base unmeasured, naming the commit and carrying git's message, when git cannot list the renames", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const renamed = readRenamedSinceBase({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
      git: {
        renamedSince: vi.fn<GitPort["renamedSince"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git diff",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
          },
        }),
      },
    });

    expect(renamed).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        failure: {
          kind: "git-failed",
          command: "git diff",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
        },
      },
    });
  });
});
