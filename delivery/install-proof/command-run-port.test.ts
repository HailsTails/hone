import { describe, expect, it, vi } from "vitest";

import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import { createCommandRunPort, createProofCommandPolicy } from "./command-run-port.ts";

describe("createProofCommandPolicy", () => {
  it.each([
    { command: "git", launch: "direct" },
    { command: "node", launch: "direct" },
    { command: "npm", launch: "command-shim" },
    { command: "pnpm", launch: "command-shim" },
  ] as const)(
    "runs $command by name as a $launch launch, captured, up to a mebibyte, with no time-out, less every GIT_ variable",
    ({ command, launch }) => {
      const policy = createProofCommandPolicy(command);

      const environment = policy.environment({
        ambient: {
          GIT_DIR: "/elsewhere/.git",
          GIT_INDEX_FILE: "/elsewhere/.git/index",
          PATH: "/usr/bin",
          HOME: "/home/someone",
        },
      });

      expect({ ...policy, environment }).toEqual({
        executable: command,
        launch,
        environment: { PATH: "/usr/bin", HOME: "/home/someone" },
        timeoutMilliseconds: undefined,
        maximumOutputBytes: 1048576,
        stdout: "captured",
        replyPipe: "none",
      });
    },
  );
});

describe("createCommandRunPort", () => {
  it("runs the command's own execution in the requested directory and reports its exit with stdout before stderr", () => {
    const pnpm = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: { status: 1, stdout: "installed\n", stderr: "warned\n" },
    });
    const unused = vi.fn<ExecutionPort<"captured", "none">["run"]>();
    const commands = createCommandRunPort({
      executions: {
        git: { run: unused },
        node: { run: unused },
        npm: { run: unused },
        pnpm: { run: pnpm },
      },
    });

    const run = commands.run({ command: "pnpm", arguments: ["install"], directory: "/consumer" });

    expect({ run, pnpm: pnpm.mock.calls, unused: unused.mock.calls }).toEqual({
      run: { outcome: "exited", exitCode: 1, output: "installed\nwarned\n" },
      pnpm: [[{ arguments: ["install"], cwd: "/consumer" }]],
      unused: [],
    });
  });

  it("reports an execution that failed to finish as not exited, with its detail", () => {
    const git = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "launch-failed",
        detail: "spawnSync git ENOENT",
        stdout: "",
        stderr: "",
        code: "ENOENT",
        signal: undefined,
      },
    });
    const unused = vi.fn<ExecutionPort<"captured", "none">["run"]>();
    const commands = createCommandRunPort({
      executions: {
        git: { run: git },
        node: { run: unused },
        npm: { run: unused },
        pnpm: { run: unused },
      },
    });

    const run = commands.run({ command: "git", arguments: ["init", "-q"], directory: "/consumer" });

    expect(run).toEqual({ outcome: "not-exited", detail: "spawnSync git ENOENT" });
  });

  it("reports a directory that is not an absolute path as not exited, without running anything", () => {
    const node = vi.fn<ExecutionPort<"captured", "none">["run"]>();
    const unused = vi.fn<ExecutionPort<"captured", "none">["run"]>();
    const commands = createCommandRunPort({
      executions: {
        git: { run: unused },
        node: { run: node },
        npm: { run: unused },
        pnpm: { run: unused },
      },
    });

    const run = commands.run({ command: "node", arguments: ["entry.js"], directory: "consumer" });

    expect({ run, node: node.mock.calls }).toEqual({
      run: { outcome: "not-exited", detail: "consumer is not an absolute path" },
      node: [],
    });
  });
});
