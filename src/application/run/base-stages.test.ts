import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { LandingDirectivesPort } from "../ports/engine/landing-directives-port.ts";
import type { GitCommitPort } from "../ports/git-commit-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import { createBaseStage, createReadsStage } from "./base-stages.ts";

describe("createBaseStage", () => {
  it("resolves a target through the commit port, under the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>().mockReturnValue({
      outcome: "ok",
      value: baseCommit.value,
    });
    const baseStage = createBaseStage({
      git: { readCommit, readMergeBase },
      repoRoot: repoRoot.value,
    });

    const base = baseStage({ request: { kind: "target", target: "origin/main" } });

    expect({
      base,
      readCommit: readCommit.mock.calls,
      readMergeBase: readMergeBase.mock.calls,
    }).toEqual({
      base: {
        outcome: "ok",
        value: {
          measured: "yes",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "branch-point",
          target: "origin/main",
        },
      },
      readCommit: [[{ repoRoot: "/repo", revision: "origin/main" }]],
      readMergeBase: [[{ repoRoot: "/repo", commit: "1234567890abcdef1234567890abcdef12345678" }]],
    });
  });
});

describe("createReadsStage", () => {
  it("reads the changes since the base's commit through git, under the repository root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [] });
    const readsStage = createReadsStage({
      git: {
        changedSince,
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
      repoRoot: repoRoot.value,
    });

    const reads = readsStage({
      base: {
        measured: "yes",
        commit: baseCommit.value,
        provenance: "in-history",
      },
    });

    const changes = reads.changes();

    expect({ changes, changedSince: changedSince.mock.calls }).toEqual({
      changes: {
        measured: "yes",
        paths: new Set(),
        landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
      },
      changedSince: [[{ repoRoot: "/repo", since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
    });
  });
});
