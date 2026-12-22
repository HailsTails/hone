import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import {
  createHostSessionLaunch,
  createExecutionPort,
  createExecutionSpawn,
  type ExecutionPolicy,
  type ExecutionSpawn,
  type ExecutionSpawnProvider,
} from "./execution-port.ts";

const WORKING_DIRECTORY = "D:\\work\\project files";

describe("createExecutionPort", () => {
  it("hands a run's request to the spawn with the bound policy and environment", () => {
    const workingDirectory = createAbsoluteRoot(WORKING_DIRECTORY);
    assert(workingDirectory.outcome === "ok");
    const spawn = vi.fn<ExecutionSpawn<"passed-through", "opened">>().mockReturnValue({
      outcome: "ok",
      value: { status: 7, stderr: "warnings", reply: "measured" },
    });
    const execution = createExecutionPort({
      spawn,
      launch: "direct",
      policy: {
        executable: "node",
        environment: vi
          .fn<ExecutionPolicy<"passed-through", "opened">["environment"]>()
          .mockReturnValue({ searchPath: "child search path", mode: "isolated" }),
        timeoutMilliseconds: 60000,
        maximumOutputBytes: 16777216,
        stdout: "passed-through",
        replyPipe: "opened",
      },
      ambientEnvironment: {},
    });

    const executionOutcome = execution.run({
      arguments: ["tool entry.mjs", "--label=a & b"],
      cwd: workingDirectory.value,
      input: "the request",
    });

    expect({ executionOutcome, spawn: spawn.mock.calls }).toEqual({
      executionOutcome: {
        outcome: "ok",
        value: { status: 7, stderr: "warnings", reply: "measured" },
      },
      spawn: [
        [
          {
            executable: "node",
            launch: "direct",
            arguments: ["tool entry.mjs", "--label=a & b"],
            cwd: workingDirectory.value,
            input: "the request",
            environment: { searchPath: "child search path", mode: "isolated" },
            timeoutMilliseconds: 60000,
            maximumOutputBytes: 16777216,
            stdout: "passed-through",
            replyPipe: "opened",
          },
        ],
      ],
    });
  });

  it("asks the policy for its environment once, from the ambient environment, however many runs follow", () => {
    const environment = vi
      .fn<ExecutionPolicy<"captured", "none">["environment"]>()
      .mockReturnValue({ searchPath: "child search path" });
    const spawn = vi.fn<ExecutionSpawn<"captured", "none">>().mockReturnValue({
      outcome: "ok",
      value: { status: 0, stdout: "", stderr: "" },
    });
    const execution = createExecutionPort({
      spawn,
      launch: "direct",
      policy: {
        executable: "node",
        environment,
        timeoutMilliseconds: undefined,
        maximumOutputBytes: 1024,
        stdout: "captured",
        replyPipe: "none",
      },
      ambientEnvironment: { searchPath: "original search path", unused: undefined },
    });

    execution.run({ arguments: ["first.mjs"] });
    execution.run({ arguments: ["second.mjs"] });

    expect(environment.mock.calls).toEqual([
      [{ ambient: { searchPath: "original search path", unused: undefined } }],
    ]);
  });

  it("keeps the policy, environment and arguments it was given when the caller changes them later", () => {
    const ambientEnvironment = { searchPath: "original search path" };
    const childEnvironment = { searchPath: "child search path" };
    const policy = {
      executable: "node",
      environment: vi
        .fn<ExecutionPolicy<"captured", "none">["environment"]>()
        .mockReturnValue(childEnvironment),
      timeoutMilliseconds: 60000,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    } satisfies ExecutionPolicy<"captured", "none">;
    const spawn = vi.fn<ExecutionSpawn<"captured", "none">>().mockReturnValue({
      outcome: "ok",
      value: { status: 0, stdout: "", stderr: "" },
    });
    const execution = createExecutionPort({
      spawn,
      policy,
      launch: "command-shim",
      ambientEnvironment,
    });
    const commandArguments = ["tool entry.mjs"];
    ambientEnvironment.searchPath = "changed ambient";
    childEnvironment.searchPath = "changed child";
    policy.executable = "other";
    policy.timeoutMilliseconds = 1;
    policy.maximumOutputBytes = 1;

    execution.run({ arguments: commandArguments });
    commandArguments[0] = "changed argument";

    expect(spawn.mock.calls).toEqual([
      [
        {
          executable: "node",
          launch: "command-shim",
          arguments: ["tool entry.mjs"],
          environment: { searchPath: "child search path" },
          timeoutMilliseconds: 60000,
          maximumOutputBytes: 1024,
          stdout: "captured",
          replyPipe: "none",
        },
      ],
    ]);
  });

  it.each([
    { executable: "", timeoutMilliseconds: undefined, maximumOutputBytes: 1024 },
    { executable: "node", timeoutMilliseconds: undefined, maximumOutputBytes: 0 },
    { executable: "node", timeoutMilliseconds: undefined, maximumOutputBytes: 1.5 },
    { executable: "node", timeoutMilliseconds: 0, maximumOutputBytes: 1024 },
    { executable: "node", timeoutMilliseconds: 1.5, maximumOutputBytes: 1024 },
  ])("refuses invalid fixed policy before any spawn: %j", (invalidPolicy) => {
    const environment = vi
      .fn<ExecutionPolicy<"captured", "none">["environment"]>()
      .mockReturnValue({});
    const spawn = vi.fn<ExecutionSpawn<"captured", "none">>();
    const execution = createExecutionPort({
      spawn,
      launch: "direct",
      policy: {
        ...invalidPolicy,
        environment,
        stdout: "captured",
        replyPipe: "none",
      },
      ambientEnvironment: {},
    });

    const first = execution.run({ arguments: [] });
    const later = execution.run({ arguments: ["later"] });

    expect({ first, later, spawn: spawn.mock.calls }).toEqual({
      first: {
        outcome: "failed",
        error: {
          kind: "policy-invalid",
          detail: expect.any(String),
          stdout: "",
          stderr: "",
          code: undefined,
          signal: undefined,
        },
      },
      later: {
        outcome: "failed",
        error: {
          kind: "policy-invalid",
          detail: expect.any(String),
          stdout: "",
          stderr: "",
          code: undefined,
          signal: undefined,
        },
      },
      spawn: [],
    });
  });

  it("retains a construction-time environment binding failure across runs without spawning", () => {
    const workingDirectory = createAbsoluteRoot(WORKING_DIRECTORY);
    assert(workingDirectory.outcome === "ok");
    const policy: ExecutionPolicy<"captured", "none"> = {
      executable: "node",
      environment: () => expect.fail("environment binding failed"),
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    };
    const environment = vi.spyOn(policy, "environment");
    const spawn = vi.fn<ExecutionSpawn<"captured", "none">>();
    const execution = createExecutionPort({
      spawn,
      launch: "direct",
      policy,
      ambientEnvironment: { searchPath: "fixture path" },
    });

    const first = execution.run({ arguments: ["first"] });
    const second = execution.run({ arguments: ["second"], cwd: workingDirectory.value });

    expect({ first, second, environment: environment.mock.calls, spawn: spawn.mock.calls }).toEqual(
      {
        first: {
          outcome: "failed",
          error: {
            kind: "policy-invalid",
            detail: expect.stringContaining("environment binding failed"),
            stdout: "",
            stderr: "",
            code: undefined,
            signal: undefined,
          },
        },
        second: {
          outcome: "failed",
          error: {
            kind: "policy-invalid",
            detail: expect.stringContaining("environment binding failed"),
            stdout: "",
            stderr: "",
            code: undefined,
            signal: undefined,
          },
        },
        environment: [[{ ambient: { searchPath: "fixture path" } }]],
        spawn: [],
      },
    );
  });

  it("preserves a classified spawn failure and allows a policy without a timeout", () => {
    const spawn = vi.fn<ExecutionSpawn<"captured", "none">>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "output-limit-exceeded",
        detail: "output limit reached",
        stdout: "partial diagnostics",
        stderr: "partial warnings",
        code: "ENOBUFS",
        signal: "SIGKILL",
      },
    });
    const execution = createExecutionPort({
      spawn,
      launch: "direct",
      policy: {
        executable: "git",
        environment: vi
          .fn<ExecutionPolicy<"captured", "none">["environment"]>()
          .mockReturnValue({}),
        timeoutMilliseconds: undefined,
        maximumOutputBytes: 268435456,
        stdout: "captured",
        replyPipe: "none",
      },
      ambientEnvironment: {},
    });

    const executionOutcome = execution.run({ arguments: ["status", "--porcelain"] });

    expect({ executionOutcome, spawn: spawn.mock.calls }).toEqual({
      executionOutcome: {
        outcome: "failed",
        error: {
          kind: "output-limit-exceeded",
          detail: "output limit reached",
          stdout: "partial diagnostics",
          stderr: "partial warnings",
          code: "ENOBUFS",
          signal: "SIGKILL",
        },
      },
      spawn: [
        [
          {
            executable: "git",
            launch: "direct",
            arguments: ["status", "--porcelain"],
            environment: {},
            timeoutMilliseconds: undefined,
            maximumOutputBytes: 268435456,
            stdout: "captured",
            replyPipe: "none",
          },
        ],
      ],
    });
  });
});

describe("createExecutionSpawn", () => {
  it("maps direct argv and native cwd into UTF8 bounded hidden execution while preserving an ordinary nonzero exit", () => {
    const workingDirectory = createAbsoluteRoot(WORKING_DIRECTORY);
    assert(workingDirectory.outcome === "ok");
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, "diagnostics λ", "warnings"],
      stdout: "diagnostics λ",
      stderr: "warnings",
      status: 2,
      signal: null,
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: ["tool entry.mjs", "--label=a & b"],
      cwd: workingDirectory.value,
      environment: { searchPath: "child path", optional: undefined },
      timeoutMilliseconds: 60000,
      maximumOutputBytes: 16777216,
      stdout: "captured",
      replyPipe: "none",
    });

    expect({ spawnOutcome, spawned: spawnProvider.mock.calls }).toEqual({
      spawnOutcome: {
        outcome: "ok",
        value: { status: 2, stdout: "diagnostics λ", stderr: "warnings" },
      },
      spawned: [
        [
          {
            command: "node",
            commandArguments: ["tool entry.mjs", "--label=a & b"],
            options: {
              encoding: "utf8",
              cwd: workingDirectory.value,
              env: { searchPath: "child path", optional: undefined },
              windowsHide: true,
              windowsVerbatimArguments: false,
              stdio: ["pipe", "pipe", "pipe"],
              timeout: 60000,
              killSignal: "SIGKILL",
              maxBuffer: 16777216,
            },
          },
        ],
      ],
    });
  });

  it.each([
    { launch: "direct", platform: "win32" },
    { launch: "direct", platform: "linux" },
    { launch: "command-shim", platform: "linux" },
  ] as const)(
    "launches a $launch executable on $platform by itself, its arguments as given",
    ({ launch, platform }) => {
      const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
        pid: 42,
        output: [null, "", ""],
        stdout: "",
        stderr: "",
        status: 0,
        signal: null,
      });
      const spawn = createExecutionSpawn({ spawnProvider, platform });

      const spawnOutcome = spawn({
        executable: "pnpm",
        launch,
        arguments: ["add", "proof scratch/hone.tgz"],
        environment: { comspec: "C:\\Windows\\system32\\cmd.exe" },
        timeoutMilliseconds: undefined,
        maximumOutputBytes: 1024,
        stdout: "captured",
        replyPipe: "none",
      });

      expect({ handed: spawnProvider.mock.calls, spawnOutcome }).toEqual({
        handed: [
          [
            {
              command: "pnpm",
              commandArguments: ["add", "proof scratch/hone.tgz"],
              options: {
                encoding: "utf8",
                env: { comspec: "C:\\Windows\\system32\\cmd.exe" },
                windowsHide: true,
                windowsVerbatimArguments: false,
                stdio: ["pipe", "pipe", "pipe"],
                timeout: undefined,
                killSignal: "SIGKILL",
                maxBuffer: 1024,
              },
            },
          ],
        ],
        spawnOutcome: { outcome: "ok", value: { status: 0, stdout: "", stderr: "" } },
      });
    },
  );

  it("launches a command shim on win32 through the command processor, with its escaped line passed verbatim and no shell", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, "added\n", ""],
      stdout: "added\n",
      stderr: "",
      status: 0,
      signal: null,
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "win32" });

    const spawned = spawn({
      executable: "pnpm",
      launch: "command-shim",
      arguments: ["add", "proof scratch/hone.tgz"],
      environment: { comspec: "C:\\Windows\\system32\\cmd.exe" },
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect({ spawned, calls: spawnProvider.mock.calls }).toEqual({
      spawned: { outcome: "ok", value: { status: 0, stdout: "added\n", stderr: "" } },
      calls: [
        [
          {
            command: "C:\\Windows\\system32\\cmd.exe",
            commandArguments: [
              "/d",
              "/s",
              "/c",
              '"pnpm ^^^"add^^^" ^^^"proof^^^ scratch/hone.tgz^^^""',
            ],
            options: {
              encoding: "utf8",
              env: { comspec: "C:\\Windows\\system32\\cmd.exe" },
              windowsHide: true,
              windowsVerbatimArguments: true,
              stdio: ["pipe", "pipe", "pipe"],
              timeout: undefined,
              killSignal: "SIGKILL",
              maxBuffer: 1024,
            },
          },
        ],
      ],
    });
  });

  it("passes output through and reads the reply from its own pipe when the policy opens one", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, null, "warnings", '{"outcome":"measured","runs":[]}'],
      stdout: "",
      stderr: "warnings",
      status: 0,
      signal: null,
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: ["measure.mjs"],
      input: "the request",
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "passed-through",
      replyPipe: "opened",
    });

    expect({ spawnOutcome, spawned: spawnProvider.mock.calls }).toEqual({
      spawnOutcome: {
        outcome: "ok",
        value: { status: 0, stderr: "warnings", reply: '{"outcome":"measured","runs":[]}' },
      },
      spawned: [
        [
          {
            command: "node",
            commandArguments: ["measure.mjs"],
            options: {
              encoding: "utf8",
              input: "the request",
              env: {},
              stdio: ["pipe", "inherit", "pipe", "pipe"],
              windowsHide: true,
              windowsVerbatimArguments: false,
              timeout: undefined,
              killSignal: "SIGKILL",
              maxBuffer: 1024,
            },
          },
        ],
      ],
    });
  });

  it("fails as a host failure when the policy opens a reply pipe the process left unreadable", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, null, "warnings", null],
      stdout: "",
      stderr: "warnings",
      status: 0,
      signal: null,
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: ["measure.mjs"],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "passed-through",
      replyPipe: "opened",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "host-failed",
        detail: "the process exited without a readable reply pipe",
        stdout: "",
        stderr: "warnings",
        code: undefined,
        signal: undefined,
      },
    });
  });

  it.each([
    { code: "ETIMEDOUT", kind: "timed-out" },
    { code: "ENOBUFS", kind: "output-limit-exceeded" },
    { code: "ENOENT", kind: "launch-failed" },
  ])(
    "classifies native $code before a simultaneous signal and retains available diagnostics",
    ({ code, kind }) => {
      const launchError: NodeJS.ErrnoException = new Error("native launch detail");
      launchError.code = code;
      const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
        pid: 42,
        output: [null, "partial out", "partial err"],
        stdout: "partial out",
        stderr: "partial err",
        status: null,
        signal: "SIGTERM",
        error: launchError,
      });
      const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

      const spawnOutcome = spawn({
        executable: "node",
        launch: "direct",
        arguments: ["tool.mjs"],
        environment: {},
        timeoutMilliseconds: undefined,
        maximumOutputBytes: 1024,
        stdout: "captured",
        replyPipe: "none",
      });

      expect(spawnOutcome).toEqual({
        outcome: "failed",
        error: {
          kind,
          detail: "native launch detail",
          stdout: "partial out",
          stderr: "partial err",
          code,
          signal: "SIGTERM",
        },
      });
    },
  );

  it("reports a signalled null exit as terminated with retained output", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, "unfinished", "signal detail"],
      stdout: "unfinished",
      stderr: "signal detail",
      status: null,
      signal: "SIGKILL",
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: [],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "terminated",
        detail: "the process was ended by signal SIGKILL",
        stdout: "unfinished",
        stderr: "signal detail",
        code: undefined,
        signal: "SIGKILL",
      },
    });
  });

  it("refuses an unexplained null status rather than certifying an ordinary exit", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockReturnValue({
      pid: 42,
      output: [null, "unfinished", ""],
      stdout: "unfinished",
      stderr: "",
      status: null,
      signal: null,
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: [],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "host-failed",
        detail: "the process reported no exit status or signal",
        stdout: "unfinished",
        stderr: "",
        code: undefined,
        signal: undefined,
      },
    });
  });

  it("reports a thrown host error by its message", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockThrow(new Error("host failure"));
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: [],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "host-failed",
        detail: "host failure",
        stdout: "",
        stderr: "",
        code: undefined,
        signal: undefined,
      },
    });
  });

  it("keeps a thrown host error's message together with the output, code and signal it carries", () => {
    const thrown: NodeJS.ErrnoException = new Error("host failure");
    thrown.code = "EHOST";
    Object.defineProperties(thrown, {
      stdout: { value: "caught out" },
      stderr: { value: "caught err" },
      signal: { value: "SIGTERM" },
    });
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockThrow(thrown);
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: [],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "host-failed",
        detail: "host failure",
        stdout: "caught out",
        stderr: "caught err",
        code: "EHOST",
        signal: "SIGTERM",
      },
    });
  });

  it("preserves available output, code and signal from a caught external host failure", () => {
    const spawnProvider = vi.fn<ExecutionSpawnProvider>().mockThrow({
      stdout: "caught out",
      stderr: "caught err",
      code: "EHOST",
      signal: "SIGTERM",
    });
    const spawn = createExecutionSpawn({ spawnProvider, platform: "linux" });

    const spawnOutcome = spawn({
      executable: "node",
      launch: "direct",
      arguments: [],
      environment: {},
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 1024,
      stdout: "captured",
      replyPipe: "none",
    });

    expect(spawnOutcome).toEqual({
      outcome: "failed",
      error: {
        kind: "host-failed",
        detail: "[object Object]",
        stdout: "caught out",
        stderr: "caught err",
        code: "EHOST",
        signal: "SIGTERM",
      },
    });
  });
});

describe("createHostSessionLaunch", () => {
  it("runs the executable with its arguments, writes to its input, and hands on its reply pipe, error output and end", async () => {
    const replied = vi.fn();
    const erred = vi.fn();
    const ended = Promise.withResolvers<{ readonly detail: string }>();
    const launch = createHostSessionLaunch({ executable: process.execPath });

    const channel = launch({
      arguments: [
        "--input-type=module",
        "--eval",
        'import { writeFileSync } from "node:fs"; for await (const line of process.stdin) { writeFileSync(3, `got ${line}`); process.stderr.write("noted"); }',
      ],
      events: { replied, erred, ended: ended.resolve },
    });
    channel.send({ text: "one\n" });
    channel.close();
    await ended.promise;

    expect({ replied: replied.mock.calls, erred: erred.mock.calls }).toEqual({
      replied: [[{ chunk: "got one\n" }]],
      erred: [[{ chunk: "noted" }]],
    });
  });

  it("ends with the status the process exits with", async () => {
    const ended = Promise.withResolvers<{ readonly detail: string }>();
    const launch = createHostSessionLaunch({ executable: process.execPath });

    launch({
      arguments: ["--eval", "process.exit(37)"],
      events: { replied: vi.fn(), erred: vi.fn(), ended: ended.resolve },
    });
    const ending = await ended.promise;

    expect(ending).toEqual({ detail: expect.stringContaining("37") });
  });

  it("ends with why, rather than throwing, when the executable cannot start and is written to", async () => {
    const ended = Promise.withResolvers<{ readonly detail: string }>();
    const launch = createHostSessionLaunch({ executable: "/hone-absent/node" });

    const channel = launch({
      arguments: [],
      events: { replied: vi.fn(), erred: vi.fn(), ended: ended.resolve },
    });
    channel.send({ text: "one\n" });
    const ending = await ended.promise;

    expect(ending).toEqual({ detail: expect.stringContaining("ENOENT") });
  });

  it("ends with why, rather than throwing, when it writes to a process that closed its input", async () => {
    const opened = Promise.withResolvers<{ readonly chunk: string }>();
    const ended = Promise.withResolvers<{ readonly detail: string }>();
    const launch = createHostSessionLaunch({ executable: process.execPath });
    const channel = launch({
      arguments: [
        "--eval",
        'const fs = require("node:fs"); fs.closeSync(0); fs.writeSync(3, "closed\\n"); setTimeout(() => {}, 1000);',
      ],
      events: { replied: opened.resolve, erred: vi.fn(), ended: ended.resolve },
    });
    await opened.promise;

    channel.send({ text: "one\n" });
    const ending = await ended.promise;

    expect(ending).toEqual({ detail: expect.stringContaining("EPIPE") });
  });

  it("lets a process that never closes its channel exit once it releases it", async () => {
    const ended = Promise.withResolvers<{ readonly detail: string }>();
    const portModule = import.meta.resolve("./execution-port.ts");
    const launch = createHostSessionLaunch({ executable: process.execPath });

    launch({
      arguments: [
        "--input-type=module",
        "--eval",
        `const { createHostSessionLaunch } = await import(process.argv[1]); const channel = createHostSessionLaunch({ executable: process.execPath })({ arguments: ["--eval", 'process.stdin.once("data", () => require("node:fs").writeSync(3, "replied" + String.fromCharCode(10)))'], events: { replied: () => channel.release(), erred: () => undefined, ended: () => undefined } }); channel.hold(); channel.send({ text: "one" + String.fromCharCode(10) });`,
        portModule,
      ],
      events: { replied: vi.fn(), erred: vi.fn(), ended: ended.resolve },
    });
    const ending = await ended.promise;

    expect(ending).toEqual({ detail: expect.stringContaining("status 0") });
  });
});
