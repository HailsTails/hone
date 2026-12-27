import { describe, expect, it, vi } from "vitest";

import type {
  ExecutionLaunch,
  ExecutionPort,
} from "../../src/infrastructure/node/process/execution-port.ts";
import {
  createCommandRunPort,
  createProofCommandExecutions,
  createProofCommandPolicy,
} from "./command-run-port.ts";

describe("createProofCommandPolicy", () => {
  it("runs the given executable, captured, up to a mebibyte, with no time-out, less every GIT_ variable", () => {
    const policy = createProofCommandPolicy({ executable: "/opt/node/bin/node" });

    const environment = policy.environment({
      ambient: {
        GIT_DIR: "/elsewhere/.git",
        GIT_INDEX_FILE: "/elsewhere/.git/index",
        PATH: "/usr/bin",
        HOME: "/home/someone",
      },
    });

    expect({ ...policy, environment }).toEqual({
      executable: "/opt/node/bin/node",
      environment: { PATH: "/usr/bin", HOME: "/home/someone" },
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1048576,
      stdout: "captured",
      replyPipe: "none",
    });
  });
});

describe("createProofCommandExecutions", () => {
  it("launches git and the given node directly, and npm and pnpm by name through their command shims", () => {
    const git = { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() };
    const node = { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() };
    const npm = { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() };
    const pnpm = { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() };
    const createExecution = vi
      .fn<
        (host: {
          readonly executable: string;
          readonly launch: ExecutionLaunch;
        }) => ExecutionPort<"captured", "none">
      >()
      .mockReturnValueOnce(git)
      .mockReturnValueOnce(node)
      .mockReturnValueOnce(npm)
      .mockReturnValueOnce(pnpm);

    const executions = createProofCommandExecutions({
      nodeExecutable: "/opt/node/bin/node",
      createExecution,
    });

    expect({ executions, calls: createExecution.mock.calls }).toEqual({
      executions: { git, node, npm, pnpm },
      calls: [
        [{ executable: "git", launch: "direct" }],
        [{ executable: "/opt/node/bin/node", launch: "direct" }],
        [{ executable: "npm", launch: "command-shim" }],
        [{ executable: "pnpm", launch: "command-shim" }],
      ],
    });
  });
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

  it("reports an execution that failed to finish as not exited, carrying the executor's failure", () => {
    const git = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "launch-failed",
        parserText: { kind: "parser-text", parser: "node", text: "spawnSync git ENOENT" },
        stdout: "partial",
        stderr: "fatal: no git",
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

    expect(run).toEqual({
      outcome: "not-exited",
      cause: {
        kind: "run-failed",
        failure: {
          kind: "launch-failed",
          parserText: { kind: "parser-text", parser: "node", text: "spawnSync git ENOENT" },
          stdout: "partial",
          stderr: "fatal: no git",
        },
      },
    });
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
      run: {
        outcome: "not-exited",
        cause: { kind: "directory-not-absolute", directory: "consumer" },
      },
      node: [],
    });
  });
});
