import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../application/ports/host/process-port.ts";
import type { FilePresence } from "../../domain/repository/file-presence.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createPathPort } from "../../infrastructure/node/path-port.ts";
import type { CommandHandler } from "../composed-command.ts";
import type { ToolInvocation } from "../tool-ports.ts";
import {
  createNamedSettingsCommand,
  createNotReadyCommand,
  settingsRequiringCommandOf,
} from "./version-chosen-command.ts";

type NamedRoutingRow = {
  readonly repo: string;
  readonly versionOne: FilePresence;
  readonly versionTwo: FilePresence;
};

describe("createNamedSettingsCommand", () => {
  it.each<NamedRoutingRow>([
    { repo: "versionTwo", versionOne: "absent", versionTwo: "present" },
    { repo: "neither", versionOne: "absent", versionTwo: "absent" },
  ])(
    "routes a request to the named handler when supported, given $repo",
    async ({ versionOne, versionTwo }) => {
      const run = vi.fn<CommandHandler>().mockResolvedValue(undefined);
      const exists = vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce(versionOne)
        .mockReturnValueOnce(versionTwo);
      const ports = {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      };
      const command: ToolInvocation = {
        process: {
          arguments: ["--repo", "/repo"],
          writeOut: vi.fn<ProcessPort["writeOut"]>(),
          writeError: vi.fn<ProcessPort["writeError"]>(),
          exitWith: vi.fn<ProcessPort["exitWith"]>(),
        },
        moduleUrl: "file:///install/src/hone.ts",
        remedyInvocation: "installed-hone",
      };
      const handler = createNamedSettingsCommand({ ports, run });

      await handler(command);

      expect(exists.mock.calls).toEqual([
        [{ path: "/repo/disciplines.json" }],
        [{ path: "/repo/hone.config.json" }],
      ]);
      expect(run).toHaveBeenCalledExactlyOnceWith(command);
    },
  );

  it("delegates a command line whose --repo names no folder to the named handler, reading no settings", async () => {
    const run = vi.fn<CommandHandler>().mockResolvedValue(undefined);
    const exists = vi.fn<FileTextPort["exists"]>();
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo"],
        writeOut: vi.fn<ProcessPort["writeOut"]>(),
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith: vi.fn<ProcessPort["exitWith"]>(),
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = createNamedSettingsCommand({ ports, run });

    await handler(command);

    expect(exists).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(command);
  });

  it("prints the settings-in-both-versions line and exits 2 before calling the named handler", async () => {
    const run = vi.fn<CommandHandler>();
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = createNamedSettingsCommand({ ports, run });

    await handler(command);

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/disciplines.json" }],
      [{ path: "/repo/hone.config.json" }],
    ]);
    expect(run).not.toHaveBeenCalled();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: expect.stringMatching(/^load failure: settings-in-both-versions \/repo\b[^\n]*\n$/u),
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });

  it("asks a version one repository to upgrade before starting an engine command", async () => {
    const run = vi.fn<CommandHandler>();
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = createNamedSettingsCommand({ ports, run });

    await handler(command);

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/disciplines.json" }],
      [{ path: "/repo/hone.config.json" }],
    ]);
    expect(run).not.toHaveBeenCalled();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: expect.stringMatching(
        /^load failure: upgrade-needed disciplines\.json\b[^\n]*\bhone upgrade --repo \.\.\/repo\b[^\n]*\n$/u,
      ),
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});

describe("settingsRequiringCommandOf", () => {
  it("hands the migration handler the original request for a version one repository", async () => {
    const versionOne = vi.fn<CommandHandler>().mockResolvedValue(undefined);
    const versionTwo = vi.fn<CommandHandler>();
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut: vi.fn<ProcessPort["writeOut"]>(),
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith: vi.fn<ProcessPort["exitWith"]>(),
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = settingsRequiringCommandOf({ ports, versionOne, versionTwo });

    await handler(command);

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/disciplines.json" }],
      [{ path: "/repo/hone.config.json" }],
    ]);
    expect(versionOne).toHaveBeenCalledExactlyOnceWith(command);
    expect(versionTwo).not.toHaveBeenCalled();
  });

  it("runs the version two handler for a repository holding hone.config.json", async () => {
    const versionOne = vi.fn<CommandHandler>();
    const versionTwo = vi.fn<CommandHandler>().mockResolvedValue(undefined);
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut: vi.fn<ProcessPort["writeOut"]>(),
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith: vi.fn<ProcessPort["exitWith"]>(),
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = settingsRequiringCommandOf({ ports, versionOne, versionTwo });

    await handler(command);

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/disciplines.json" }],
      [{ path: "/repo/hone.config.json" }],
    ]);
    expect(versionTwo).toHaveBeenCalledExactlyOnceWith(command);
    expect(versionOne).not.toHaveBeenCalled();
  });

  it("prints the config-absent line and exits 2, running neither handler, when the repository holds neither settings file", async () => {
    const versionOne = vi.fn<CommandHandler>();
    const versionTwo = vi.fn<CommandHandler>();
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const handler = settingsRequiringCommandOf({ ports, versionOne, versionTwo });

    await handler(command);

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/disciplines.json" }],
      [{ path: "/repo/hone.config.json" }],
    ]);
    expect(versionOne).not.toHaveBeenCalled();
    expect(versionTwo).not.toHaveBeenCalled();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: expect.stringMatching(/^load failure: config-absent \/repo\b[^\n]*\n$/u),
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});

describe("createNotReadyCommand", () => {
  it("prints one not-ready-yet line naming the command, and exits 2", async () => {
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const command: ToolInvocation = {
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    };
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const handler = createNotReadyCommand({
      command: "prune-debt",
      settingsFile: settingsFile.value,
      ports: { path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }) },
    });

    await handler(command);

    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: expect.stringMatching(
        /^load failure: not-ready-yet prune-debt\b[^\n]*\bconfig\/hone\.config\.json\n$/u,
      ),
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});
