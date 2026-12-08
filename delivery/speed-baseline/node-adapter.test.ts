import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import { createHoneCheckPort, createHoneCommandPort } from "./node-adapter.ts";

describe("createHoneCheckPort run", () => {
  it("checks the copy against the base revision in the sample's temporary folder, with the CPU-time writer preloaded, and reads the CPU time it wrote", () => {
    const roots = everyOk({
      entries: [
        "/work/copy/node_modules/@hailstails/hone/src/hone.js",
        "/work/copy",
        "/work/copy/.hone-speed-temporary",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installedEntry, copy, temporaryFolder] = roots.value;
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
      command: installedEntry,
      repo: copy,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder,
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

  it("carries the status and the check's own output when it exits with neither verdict", () => {
    const roots = everyOk({
      entries: ["/work/hone.js", "/work/copy", "/work/copy/.hone-speed-temporary"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeEntry, copy, temporaryFolder] = roots.value;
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
      command: honeEntry,
      repo: copy,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder,
    });

    expect(measured).toEqual({
      outcome: "failed",
      error: { kind: "check-exited", status: 2, output: "config refused" },
    });
  });

  it("names the missing CPU time when the check printed none", () => {
    const roots = everyOk({
      entries: ["/work/hone.js", "/work/copy", "/work/copy/.hone-speed-temporary"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeEntry, copy, temporaryFolder] = roots.value;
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
      command: honeEntry,
      repo: copy,
      baseRevision: "a4af1c897",
      temporaryFolder: temporaryFolder,
    });

    expect(measured).toEqual({ outcome: "failed", error: { kind: "cpu-time-missing" } });
  });
});

describe("createHoneCommandPort run", () => {
  it("runs the side's own hone project on its install", () => {
    const roots = everyOk({
      entries: ["/work/install/hone.js", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installedEntry, installRoot] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const commands = createHoneCommandPort({ node: { run } });

    const ran = commands.run({
      command: installedEntry,
      repo: installRoot,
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
    const roots = everyOk({
      entries: ["/work/install/hone.js", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installedEntry, installRoot] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const commands = createHoneCommandPort({ node: { run } });

    const ran = commands.run({
      command: installedEntry,
      repo: installRoot,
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
    const roots = everyOk({
      entries: ["/work/install/hone.js", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installedEntry, installRoot] = roots.value;

    const commands = createHoneCommandPort({
      node: {
        run: vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
          outcome: "ok",
          value: { status: 2, stdout: "", stderr: "load failure\n" },
        }),
      },
    });

    const ran = commands.run({
      command: installedEntry,
      repo: installRoot,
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
