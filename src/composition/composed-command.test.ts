import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../application/ports/host/path-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { loadFailureOutcome } from "../infrastructure/command-line/outcomes/command-outcome.ts";
import { mapRunLoadFailureToOutcome } from "../infrastructure/command-line/run-path/run-load-failure-outcome.ts";
import {
  commandOf,
  loadFailed,
  createCommandRunFailure,
  createStartUpFailedCommand,
  type ToolCommand,
} from "./composed-command.ts";

const PATH: PathPort = {
  join: vi.fn(),
  joinRepository: vi.fn(),
  relative: vi.fn(),
  directoryOf: vi.fn(),
  repositoryDirectoryOf: vi.fn(),
  resolve: vi.fn(),
  fromFileUrl: vi.fn(),
};

const NO_REPO: LoadFailure = {
  kind: "arguments-invalid",
  problem: { kind: "repo-unresolvable", given: "src" },
};

const MODULE_URL = "file:///install/src/hone.ts";

describe("createStartUpFailedCommand", () => {
  it("prints the start-up failure it was given for any command, running nothing", async () => {
    const process: ProcessPort = {
      arguments: ["check", "--repo", "/repo"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const handler = createStartUpFailedCommand({
      failure: { kind: "unexpected-error", detail: "hone-records: not a repo-relative path" },
    });

    await handler({ process, moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      errors: vi.mocked(process.writeError).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [{ text: "load failure: unexpected-error hone-records: not a repo-relative path\n" }],
      ],
      errors: [],
      exits: [[{ code: 2 }]],
    });
  });
});

describe("commandOf", () => {
  it("prints the parsed input's outcome through the command's printer", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<string, string, { readonly path: PathPort }> = {
      parse: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: "shop" }),
      run: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["run"]>()
        .mockResolvedValue({ outcome: "ok", value: "ran shop" }),
      print: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["print"]>()
        .mockReturnValue({ code: 0, text: "ran shop\n" }),
    };

    const handler = commandOf({ tool, ports: { path: PATH } });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({ writes: [[{ text: "ran shop\n" }]], exits: [[{ code: 0 }]] });
  });

  it("prints the parse failure and runs nothing", async () => {
    const process: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<string, string, { readonly path: PathPort }> = {
      parse: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["parse"]>()
        .mockReturnValue({ outcome: "failed", error: NO_REPO }),
      run: vi.fn<ToolCommand<string, string, { readonly path: PathPort }>["run"]>(),
      print: vi.fn<ToolCommand<string, string, { readonly path: PathPort }>["print"]>(),
    };

    const handler = commandOf({ tool, ports: { path: PATH } });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
      runs: vi.mocked(tool.run).mock.calls,
    };

    expect(output).toEqual({
      writes: [[{ text: loadFailureOutcome({ failure: NO_REPO }).text }]],
      exits: [[{ code: 2 }]],
      runs: [],
    });
  });

  it("prints a load failure the run gives", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<string, string, { readonly path: PathPort }> = {
      parse: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: "shop" }),
      run: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["run"]>()
        .mockResolvedValue(loadFailed({ failure: NO_REPO })),
      print: vi.fn<ToolCommand<string, string, { readonly path: PathPort }>["print"]>(),
    };

    const handler = commandOf({ tool, ports: { path: PATH } });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [[{ text: loadFailureOutcome({ failure: NO_REPO }).text }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints a run failure the run gives, with no upgrade command when no repository was located", async () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "command-line",
      failure: {
        kind: "not-ready-yet",
        what: { thing: "command", command: "split-records" },
        settingsFile: settingsFile.value,
      },
    };
    const expected = mapRunLoadFailureToOutcome({ failure, upgradeCommand: undefined });

    const process: ProcessPort = {
      arguments: ["--repo"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<string, string, { readonly path: PathPort }> = {
      parse: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: "shop" }),
      run: vi
        .fn<ToolCommand<string, string, { readonly path: PathPort }>["run"]>()
        .mockResolvedValue(createCommandRunFailure({ failure })),
      print: vi.fn<ToolCommand<string, string, { readonly path: PathPort }>["print"]>(),
    };

    const handler = commandOf({ tool, ports: { path: PATH } });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expected.text,
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });
});
