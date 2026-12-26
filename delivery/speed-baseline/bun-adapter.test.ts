import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import { createBunTargetInstallPort } from "./bun-adapter.ts";

describe("createBunTargetInstallPort write", () => {
  it("installs the frozen lockfile, then adds the tarball as a development dependency, preferring the local store", () => {
    const headWorktree = createAbsoluteRoot("/work/large-repo/.claude/worktrees/hone-speed-head");
    assert(headWorktree.outcome === "ok");
    const tarball = createAbsoluteRoot("/work/hone/hone-2.0.0.tgz");
    assert(tarball.outcome === "ok");
    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const installers = createBunTargetInstallPort({ bun: { run } });

    const written = installers.write({ directory: headWorktree.value, tarball: tarball.value });

    expect({ written, bun: run.mock.calls }).toEqual({
      written: { outcome: "ok", value: null },
      bun: [
        [
          {
            arguments: ["install", "--frozen-lockfile", "--prefer-offline"],
            cwd: "/work/large-repo/.claude/worktrees/hone-speed-head",
          },
        ],
        [
          {
            arguments: ["add", "--dev", "--prefer-offline", "/work/hone/hone-2.0.0.tgz"],
            cwd: "/work/large-repo/.claude/worktrees/hone-speed-head",
          },
        ],
      ],
    });
  });

  it("adds nothing, and carries bun's status and output, when the frozen install fails", () => {
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const tarball = createAbsoluteRoot("/work/hone/hone-2.0.0.tgz");
    assert(tarball.outcome === "ok");
    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: { status: 1, stdout: "", stderr: "error: not in the cache\n" },
    });
    const installers = createBunTargetInstallPort({ bun: { run } });

    const written = installers.write({ directory: repoRoot.value, tarball: tarball.value });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "hone-uninstalled",
        command: { kind: "exited", status: 1, output: "error: not in the cache\n" },
      },
    });
  });
});
