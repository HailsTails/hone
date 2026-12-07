import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import { createBunTargetInstallPort } from "./bun-adapter.ts";

describe("createBunTargetInstallPort write", () => {
  it("installs the frozen lockfile, then adds the tarball as a development dependency, preferring the local store", () => {
    const roots = everyOk({
      entries: [
        "/work/large-repo/.claude/worktrees/hone-speed-head",
        "/work/hone/hone-2.0.0.tgz",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [headWorktree, tarball] = roots.value;
    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const installers = createBunTargetInstallPort({ bun: { run } });

    const written = installers.write({
      directory: headWorktree,
      tarball: tarball,
    });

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
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/hone/hone-2.0.0.tgz"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, tarball] = roots.value;
    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: { status: 1, stdout: "", stderr: "error: not in the cache\n" },
    });
    const installers = createBunTargetInstallPort({ bun: { run } });

    const written = installers.write({
      directory: repoRoot,
      tarball: tarball,
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "hone-uninstalled",
        command: { kind: "exited", status: 1, output: "error: not in the cache\n" },
      },
    });
  });
});
