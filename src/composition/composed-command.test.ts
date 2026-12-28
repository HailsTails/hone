import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { UNLINKED } from "../infrastructure/command-line/installation/package-link.ts";
import { loadFailureOutcome } from "../infrastructure/command-line/outcomes/command-outcome.ts";
import { mapRunLoadFailureToOutcome } from "../infrastructure/command-line/run-path/run-load-failure-outcome.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  createCommandHandler,
  loadFailed,
  createCommandRunFailure,
  createUpgradeLoadFailure,
  type ToolCommand,
} from "./composed-command.ts";

const PARSED = { repo: "/repo" };

const PORTS = {
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  fileText: {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "package.json", detail: "no such file" },
    }),
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    write: vi.fn<FileTextPort["write"]>(),
  },
};

const NO_REPO: LoadFailure = {
  kind: "arguments-invalid",
  problem: { kind: "repo-unresolvable", given: "src" },
};

const MODULE_URL = "file:///install/src/hone.ts";

describe("createCommandHandler", () => {
  it("prints the parsed input's outcome through the command's printer", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>()
        .mockResolvedValue({ outcome: "ok", value: "ran shop" }),
      print: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>()
        .mockReturnValue({ code: 0, text: "ran shop\n" }),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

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
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "failed", error: NO_REPO }),
      run: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>(),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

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
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>()
        .mockResolvedValue(loadFailed({ failure: NO_REPO })),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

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
    const expected = mapRunLoadFailureToOutcome({
      failure,
      upgradeCommand: undefined,
      shown: { path: PORTS.path, repoRoot: undefined, link: UNLINKED },
    });

    const process: ProcessPort = {
      arguments: ["--repo"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>()
        .mockResolvedValue(createCommandRunFailure({ failure })),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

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

  it("prints a load failure's path from the repository the command was given", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>().mockResolvedValue(
        loadFailed({
          failure: { kind: "rule-set-not-upgraded", path: "/repo/rules/acme/rule-set.json" },
        }),
      ),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: loadFailureOutcome({
              failure: { kind: "rule-set-not-upgraded", path: "rules/acme/rule-set.json" },
            }).text,
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints a run failure's path from the repository the command was given", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>().mockResolvedValue(
        createCommandRunFailure({
          failure: {
            context: "files",
            failure: {
              kind: "file-unreadable",
              path: "/repo/hone.config.json",
              detail: "denied",
            },
          },
        }),
      ),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: "load failure: file-unreadable hone.config.json denied\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints an upgrade's load failure's paths from the repository the command was given", async () => {
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const tool: ToolCommand<typeof PARSED, string, typeof PORTS> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof PORTS>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["run"]>().mockResolvedValue(
        createUpgradeLoadFailure({
          failure: {
            kind: "records-in-both-layouts",
            path: "/repo/discipline-exceptions.json",
            folder: "/repo/discipline-exceptions",
          },
        }),
      ),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof PORTS>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports: PORTS });

    await handler({ process, remedyInvocation: "installed-hone", moduleUrl: MODULE_URL });
    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: records-in-both-layouts discipline-exceptions\.json discipline-exceptions\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it.each([
    {
      name: "a load failure path from the repository",
      installRoot: "/install",
      failure: {
        kind: "plan-refused",
        refusal: {
          kind: "projection-failed",
          failure: {
            context: "files",
            failure: { kind: "file-unwritable", path: "/repo/hone.eslint.mjs", detail: "EACCES" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      shows: "\nload failure: file-unwritable hone.eslint.mjs EACCES\n",
    },
    {
      name: "paths inside a store install through the repository's link to it",
      installRoot: "/repo/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
      failure: {
        kind: "version-one-run-failed",
        failure: {
          kind: "pass-failed",
          failure: {
            kind: "version-one-unloaded",
            failure: {
              kind: "runner-failed",
              mechanism: "eslint",
              failures: [
                {
                  kind: "toolchain-shadowed",
                  packageName: "eslint",
                  location:
                    "/repo/node_modules/.pnpm/hone/node_modules/@hailstails/hone/node_modules/eslint/lib/api.js",
                  installRoot: "/repo/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
                },
              ],
            },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      shows:
        "resolved from node_modules/@hailstails/hone/node_modules/eslint/lib/api.js inside the core install node_modules/@hailstails/hone:",
    },
  ] as const)("prints an upgrade failure's $name", async ({ installRoot, failure, shows }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const process: ProcessPort = {
      arguments: ["shop"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const ports = {
      ...PORTS,
      fileText: {
        ...PORTS.fileText,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value: '{ "name": "@hailstails/hone", "version": "3.1.0" }',
        }),
      },
    };
    const tool: ToolCommand<typeof PARSED, string, typeof ports> = {
      parse: vi
        .fn<ToolCommand<typeof PARSED, string, typeof ports>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: PARSED }),
      run: vi.fn<ToolCommand<typeof PARSED, string, typeof ports>["run"]>().mockResolvedValue({
        outcome: "failed",
        error: { failed: "upgrade", repoRoot: repoRoot.value, failure },
      }),
      print: vi.fn<ToolCommand<typeof PARSED, string, typeof ports>["print"]>(),
    };

    const handler = createCommandHandler({ tool, ports });

    await handler({
      process,
      remedyInvocation: "installed-hone",
      moduleUrl: `file://${installRoot}/src/hone.ts`,
    });
    const writes = vi.mocked(process.writeOut).mock.calls;

    expect(writes).toEqual([[{ text: expect.stringContaining(shows) }]]);
  });
});
