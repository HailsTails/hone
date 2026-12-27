import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../src/application/ports/file-system/directory-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import {
  createHoneCheckPort,
  createHoneCommandPort,
  createLaunchCountAdditions,
  createOxlintLaunchPort,
  type LaunchCountExecution,
  mapCheckToEnvironment,
} from "./node-adapter.ts";

const TMPDIR_NAME = "TMPDIR";
const TEMP_NAME = "TEMP";
const TMP_NAME = "TMP";
const NODE_OPTIONS_NAME = "NODE_OPTIONS";
const OXLINT_LAUNCHES_NAME = "HONE_SPEED_BASELINE_OXLINT_LAUNCHES";

describe("createHoneCheckPort run", () => {
  it("checks the copy against the base revision in the sample's temporary folder, with the CPU-time writer preloaded, and reads the CPU time it wrote", () => {
    const installedEntry = createAbsoluteRoot(
      "/work/copy/node_modules/@hailstails/hone/src/hone.js",
    );
    assert(installedEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary");
    assert(temporaryFolder.outcome === "ok");
    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: {
        status: 1,
        stdout: "findings\n",
        stderr: "\nhone-speed-baseline-cpu-time-microseconds 32530000\n",
      },
    });
    const createExecution = vi
      .fn<
        (request: { readonly temporaryFolder: AbsolutePath }) => ExecutionPort<"captured", "none">
      >()
      .mockReturnValue({ run });
    const checks = createHoneCheckPort({
      createExecution,
      cpuTimeReportUrl: "file:///work/hone/cpu-time-report.ts",
    });

    const measured = checks.run({
      command: installedEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect({ measured, created: createExecution.mock.calls, node: run.mock.calls }).toEqual({
      measured: { outcome: "ok", value: 32_530_000 },
      created: [[{ temporaryFolder: "/work/copy/.hone-speed-temporary" }]],
      node: [
        [
          {
            arguments: [
              "--import",
              "file:///work/hone/cpu-time-report.ts",
              "/work/copy/node_modules/@hailstails/hone/src/hone.js",
              "check",
              "--repo",
              "/work/copy",
              "--base-revision",
              "a4af1c897",
            ],
            cwd: "/work/copy",
          },
        ],
      ],
    });
  });

  it("carries what the check wrote when its run ends past the time limit", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary");
    assert(temporaryFolder.outcome === "ok");
    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "timed-out", stdout: "", stderr: "walking 812 files\n" },
    });
    const checks = createHoneCheckPort({
      createExecution: vi
        .fn<
          (request: { readonly temporaryFolder: AbsolutePath }) => ExecutionPort<"captured", "none">
        >()
        .mockReturnValue({ run }),
      cpuTimeReportUrl: "file:///work/hone/cpu-time-report.ts",
    });

    const measured = checks.run({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect(measured).toEqual({
      outcome: "failed",
      error: { kind: "check-unlaunched", detail: expect.stringMatching(/\nwalking 812 files$/u) },
    });
  });

  it("carries the status and the check's own output when it exits with neither verdict", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary");
    assert(temporaryFolder.outcome === "ok");
    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: {
        status: 2,
        stdout: "",
        stderr: "config refused\n\nhone-speed-baseline-cpu-time-microseconds 100\n",
      },
    });
    const checks = createHoneCheckPort({
      createExecution: vi
        .fn<
          (request: { readonly temporaryFolder: AbsolutePath }) => ExecutionPort<"captured", "none">
        >()
        .mockReturnValue({ run }),
      cpuTimeReportUrl: "file:///work/hone/cpu-time-report.ts",
    });

    const measured = checks.run({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect(measured).toEqual({
      outcome: "failed",
      error: { kind: "check-exited", status: 2, output: "config refused" },
    });
  });

  it("names the missing CPU time when the check printed none", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary");
    assert(temporaryFolder.outcome === "ok");
    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const checks = createHoneCheckPort({
      createExecution: vi
        .fn<
          (request: { readonly temporaryFolder: AbsolutePath }) => ExecutionPort<"captured", "none">
        >()
        .mockReturnValue({ run }),
      cpuTimeReportUrl: "file:///work/hone/cpu-time-report.ts",
    });

    const measured = checks.run({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect(measured).toEqual({ outcome: "failed", error: { kind: "cpu-time-missing" } });
  });
});

describe("createOxlintLaunchPort count", () => {
  it("creates a launches folder in the sample's temporary folder and hands it to the check", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.tmp");
    assert(temporaryFolder.outcome === "ok");
    const create = vi
      .fn<DirectoryPort["create"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const createExecution = vi.fn<LaunchCountExecution>().mockReturnValue({
      run: vi
        .fn<ExecutionPort<"captured", "none">["run"]>()
        .mockReturnValue({ outcome: "ok", value: { status: 1, stdout: "", stderr: "" } }),
    });
    const launches = createOxlintLaunchPort({
      createExecution,
      directories: {
        create,
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/work/copy/.tmp/oxlint-launches") },
    });

    launches.count({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect({ created: create.mock.calls, executions: createExecution.mock.calls }).toEqual({
      created: [[{ path: "/work/copy/.tmp/oxlint-launches" }]],
      executions: [
        [{ temporaryFolder: "/work/copy/.tmp", launchesFolder: "/work/copy/.tmp/oxlint-launches" }],
      ],
    });
  });

  it("runs the check without the CPU-time writer and counts the launches the folder holds", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.tmp");
    assert(temporaryFolder.outcome === "ok");
    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 1, stdout: "findings\n", stderr: "" } });
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [
        { name: "4242", kind: "file" },
        { name: "4243", kind: "file" },
        { name: "4250", kind: "file" },
      ],
    });
    const launches = createOxlintLaunchPort({
      createExecution: vi.fn<LaunchCountExecution>().mockReturnValue({ run }),
      directories: {
        create: vi
          .fn<DirectoryPort["create"]>()
          .mockReturnValue({ outcome: "ok", value: undefined }),
        list,
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/work/copy/.tmp/oxlint-launches") },
    });

    const counted = launches.count({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect({ counted, node: run.mock.calls, listed: list.mock.calls }).toEqual({
      counted: { outcome: "ok", value: 3 },
      node: [
        [
          {
            arguments: [
              "/work/hone.js",
              "check",
              "--repo",
              "/work/copy",
              "--base-revision",
              "a4af1c897",
            ],
            cwd: "/work/copy",
          },
        ],
      ],
      listed: [[{ path: "/work/copy/.tmp/oxlint-launches" }]],
    });
  });

  it("runs no check when the launches folder cannot be created", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.tmp");
    assert(temporaryFolder.outcome === "ok");
    const createExecution = vi.fn<LaunchCountExecution>();
    const launches = createOxlintLaunchPort({
      createExecution,
      directories: {
        create: vi.fn<DirectoryPort["create"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "directory-uncreatable", path: temporaryFolder.value, detail: "EACCES" },
        }),
        list: vi.fn<DirectoryPort["list"]>(),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/work/copy/.tmp/oxlint-launches") },
    });

    const counted = launches.count({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect({ counted, created: createExecution.mock.calls }).toEqual({
      counted: {
        outcome: "failed",
        error: {
          kind: "oxlint-launches-unread",
          path: "/work/copy/.tmp/oxlint-launches",
          detail: "EACCES",
        },
      },
      created: [],
    });
  });

  it("reads no launches when the check exits with neither verdict", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.tmp");
    assert(temporaryFolder.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>();
    const launches = createOxlintLaunchPort({
      createExecution: vi.fn<LaunchCountExecution>().mockReturnValue({
        run: vi
          .fn<ExecutionPort<"captured", "none">["run"]>()
          .mockReturnValue({ outcome: "ok", value: { status: 2, stdout: "", stderr: "crash\n" } }),
      }),
      directories: {
        create: vi
          .fn<DirectoryPort["create"]>()
          .mockReturnValue({ outcome: "ok", value: undefined }),
        list,
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/work/copy/.tmp/oxlint-launches") },
    });

    const counted = launches.count({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect({ counted, listed: list.mock.calls }).toEqual({
      counted: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      listed: [],
    });
  });

  it("names the launches folder when it cannot be read after the check", () => {
    const honeEntry = createAbsoluteRoot("/work/hone.js");
    assert(honeEntry.outcome === "ok");
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const temporaryFolder = createAbsoluteRoot("/work/copy/.tmp");
    assert(temporaryFolder.outcome === "ok");
    const launches = createOxlintLaunchPort({
      createExecution: vi.fn<LaunchCountExecution>().mockReturnValue({
        run: vi
          .fn<ExecutionPort<"captured", "none">["run"]>()
          .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } }),
      }),
      directories: {
        create: vi
          .fn<DirectoryPort["create"]>()
          .mockReturnValue({ outcome: "ok", value: undefined }),
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "directory-unreadable", path: temporaryFolder.value, detail: "ENOENT" },
        }),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/work/copy/.tmp/oxlint-launches") },
    });

    const counted = launches.count({
      command: honeEntry.value,
      repo: copy.value,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder.value,
    });

    expect(counted).toEqual({
      outcome: "failed",
      error: {
        kind: "oxlint-launches-unread",
        path: "/work/copy/.tmp/oxlint-launches",
        detail: "ENOENT",
      },
    });
  });
});

describe("createHoneCommandPort run", () => {
  it("runs the side's own hone project on its install", () => {
    const installedEntry = createAbsoluteRoot("/work/install/hone.js");
    assert(installedEntry.outcome === "ok");
    const installRoot = createAbsoluteRoot("/work/install");
    assert(installRoot.outcome === "ok");

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const commands = createHoneCommandPort({ node: { run } });

    const ran = commands.run({
      command: installedEntry.value,
      repo: installRoot.value,
      step: { subcommand: "project" },
    });

    expect({ ran, node: run.mock.calls }).toEqual({
      ran: { outcome: "ok", value: null },
      node: [
        [
          {
            arguments: ["/work/install/hone.js", "project", "--repo", "/work/install"],
            cwd: "/work/install",
          },
        ],
      ],
    });
  });

  it("runs the side's own hone record-debt on its install against the target base", () => {
    const installedEntry = createAbsoluteRoot("/work/install/hone.js");
    assert(installedEntry.outcome === "ok");
    const installRoot = createAbsoluteRoot("/work/install");
    assert(installRoot.outcome === "ok");

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const commands = createHoneCommandPort({ node: { run } });

    const ran = commands.run({
      command: installedEntry.value,
      repo: installRoot.value,
      step: { subcommand: "record-debt", baseRevision: "a4af1c897" },
    });

    expect({ ran, node: run.mock.calls }).toEqual({
      ran: { outcome: "ok", value: null },
      node: [
        [
          {
            arguments: [
              "/work/install/hone.js",
              "record-debt",
              "--repo",
              "/work/install",
              "--base-revision",
              "a4af1c897",
            ],
            cwd: "/work/install",
          },
        ],
      ],
    });
  });

  it("names the subcommand, its status and its output when it fails", () => {
    const installedEntry = createAbsoluteRoot("/work/install/hone.js");
    assert(installedEntry.outcome === "ok");
    const installRoot = createAbsoluteRoot("/work/install");
    assert(installRoot.outcome === "ok");

    const commands = createHoneCommandPort({
      node: {
        run: vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
          outcome: "ok",
          value: { status: 2, stdout: "", stderr: "load failure\n" },
        }),
      },
    });

    const ran = commands.run({
      command: installedEntry.value,
      repo: installRoot.value,
      step: { subcommand: "record-debt", baseRevision: "a4af1c897" },
    });

    expect(ran).toEqual({
      outcome: "failed",
      error: {
        kind: "hone-command-failed",
        subcommand: "record-debt",
        command: { kind: "exited", status: 2, output: "load failure\n" },
      },
    });
  });
});

describe("mapCheckToEnvironment", () => {
  it("keeps the ambient variables, points every temporary-folder variable at the sample's folder, and adds the given variables", () => {
    const pathName = "PATH";
    const temporaryFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary");
    assert(temporaryFolder.outcome === "ok");

    const environment = mapCheckToEnvironment({
      ambient: { [pathName]: "/usr/bin", [TMPDIR_NAME]: "/tmp" },
      temporaryFolder: temporaryFolder.value,
      nodeOptions: [],
      variables: { [OXLINT_LAUNCHES_NAME]: "/work/copy/.hone-speed-temporary/oxlint-launches" },
    });

    expect(environment).toEqual({
      [pathName]: "/usr/bin",
      [TMPDIR_NAME]: "/work/copy/.hone-speed-temporary",
      [TEMP_NAME]: "/work/copy/.hone-speed-temporary",
      [TMP_NAME]: "/work/copy/.hone-speed-temporary",
      [OXLINT_LAUNCHES_NAME]: "/work/copy/.hone-speed-temporary/oxlint-launches",
    });
  });

  it.each([
    {
      ambient: { [NODE_OPTIONS_NAME]: "--max-old-space-size=512" },
      nodeOptions: ["--import=file:///report.ts"],
      environment: { [NODE_OPTIONS_NAME]: "--max-old-space-size=512 --import=file:///report.ts" },
    },
    {
      ambient: {},
      nodeOptions: ["--import=file:///report.ts"],
      environment: { [NODE_OPTIONS_NAME]: "--import=file:///report.ts" },
    },
    {
      ambient: { [NODE_OPTIONS_NAME]: "" },
      nodeOptions: ["--import=file:///report.ts"],
      environment: { [NODE_OPTIONS_NAME]: "--import=file:///report.ts" },
    },
    {
      ambient: { [NODE_OPTIONS_NAME]: "--max-old-space-size=512" },
      nodeOptions: [],
      environment: { [NODE_OPTIONS_NAME]: "--max-old-space-size=512" },
    },
  ] as const)(
    "appends the given Node options to the ambient ones: $nodeOptions after $ambient",
    ({ ambient, nodeOptions, environment }) => {
      const temporaryFolder = createAbsoluteRoot("/t");
      assert(temporaryFolder.outcome === "ok");

      const mapped = mapCheckToEnvironment({
        ambient,
        temporaryFolder: temporaryFolder.value,
        nodeOptions,
        variables: {},
      });

      expect(mapped).toEqual({
        ...environment,
        [TMPDIR_NAME]: "/t",
        [TEMP_NAME]: "/t",
        [TMP_NAME]: "/t",
      });
    },
  );
});

describe("createLaunchCountAdditions", () => {
  it("appends the launch report preload and names the launches folder", () => {
    const launchesFolder = createAbsoluteRoot("/work/copy/.hone-speed-temporary/oxlint-launches");
    assert(launchesFolder.outcome === "ok");

    const additions = createLaunchCountAdditions({
      launchesFolder: launchesFolder.value,
      launchReportUrl: "file:///hone/delivery/speed-baseline/oxlint-launch-report.ts",
    });

    expect(additions).toEqual({
      nodeOptions: ["--import=file:///hone/delivery/speed-baseline/oxlint-launch-report.ts"],
      variables: {
        [OXLINT_LAUNCHES_NAME]: "/work/copy/.hone-speed-temporary/oxlint-launches",
      },
    });
  });
});
