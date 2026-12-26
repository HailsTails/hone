import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { VERSION_TWO_NEEDED } from "./commands.ts";
import { commandOf } from "./composed-command.ts";

describe("VERSION_TWO_NEEDED", () => {
  it("names the version 1 file that needs upgrading when the folder holds disciplines.json", async () => {
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: VERSION_TWO_NEEDED,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
    });

    await handler({
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    });

    expect(exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.json" });
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "load failure: upgrade-needed disciplines.json: this is a version 1 file; run npm exec --no -- hone upgrade --repo ../repo, which rewrites every version 1 file for this version, and commit what it writes\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });

  it("says the folder holds no hone.config.json when it holds no version 1 file either", async () => {
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: VERSION_TWO_NEEDED,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
    });

    await handler({
      process: {
        arguments: ["--repo", "/repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    });

    expect(exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.json" });
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });

  it("says --repo needs a value, without looking at any file, when it is given none", async () => {
    const exists = vi.fn<FileTextPort["exists"]>();
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: VERSION_TWO_NEEDED,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
    });

    await handler({
      process: {
        arguments: ["--repo"],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    });

    expect(exists).not.toHaveBeenCalled();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "load failure: arguments-invalid --repo needs a value, as in --repo <dir>\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});
