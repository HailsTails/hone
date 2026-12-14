import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type {
  ExceptionRepository,
  ExceptionRepositoryOf,
} from "../application/ports/records/exception-repository.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { SPLIT_RECORDS } from "./commands.ts";
import { commandOf } from "./composed-command.ts";

describe("SPLIT_RECORDS", () => {
  it("prints each rule file written and the single file removed, and exits 0", async () => {
    const paths = everyOk({
      entries: [
        "discipline-exceptions/authorised-locations/cd-19.json",
        "discipline-exceptions/file-carve-outs/cd-19.json",
        "discipline-exceptions.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [locations, carveOuts, single] = paths.value;
    const moveToSplitLayout = vi.fn<ExceptionRepository["moveToSplitLayout"]>().mockReturnValue({
      outcome: "ok",
      value: {
        effect: "split",
        writes: [
          {
            path: locations,
            effect: "written",
          },
          {
            path: carveOuts,
            effect: "written",
          },
          { path: single, effect: "removed" },
        ],
      },
    });
    const exceptionRepositoryOf = vi.fn<ExceptionRepositoryOf>().mockReturnValue({
      read: vi.fn<ExceptionRepository["read"]>(),
      add: vi.fn<ExceptionRepository["add"]>(),
      remove: vi.fn<ExceptionRepository["remove"]>(),
      moveToSplitLayout,
    });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: SPLIT_RECORDS,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        exceptionRepositoryOf,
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
    expect(exceptionRepositoryOf).toHaveBeenCalledExactlyOnceWith({ repoRoot: "/repo" });
    expect(moveToSplitLayout).toHaveBeenCalledExactlyOnceWith();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "discipline-exceptions/authorised-locations/cd-19.json written\ndiscipline-exceptions/file-carve-outs/cd-19.json written\ndiscipline-exceptions.json removed\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 0 });
  });

  it("exits 2 naming both layouts relative to --repo when the repository holds both", async () => {
    const moveToSplitLayout = vi.fn<ExceptionRepository["moveToSplitLayout"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "records-in-both-layouts",
        path: absolutePathSchema.parse("/repo/discipline-exceptions.json"),
        folder: absolutePathSchema.parse("/repo/discipline-exceptions"),
      },
    });
    const exceptionRepositoryOf = vi.fn<ExceptionRepositoryOf>().mockReturnValue({
      read: vi.fn<ExceptionRepository["read"]>(),
      add: vi.fn<ExceptionRepository["add"]>(),
      remove: vi.fn<ExceptionRepository["remove"]>(),
      moveToSplitLayout,
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
    });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: SPLIT_RECORDS,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        fileText: {
          exists,
          read,
          write: vi.fn<FileTextPort["write"]>(),
        },
        exceptionRepositoryOf,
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
    expect(exceptionRepositoryOf).toHaveBeenCalledExactlyOnceWith({ repoRoot: "/repo" });
    expect(moveToSplitLayout).toHaveBeenCalledExactlyOnceWith();
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: "/install/package.json" });
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "load failure: records-in-both-layouts discipline-exceptions.json discipline-exceptions: Hone reads exception records from one layout; keep each record in one of them and remove the other\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});

describe("SPLIT_RECORDS with nothing it can do", () => {
  it("says there is nothing to split for a repository already split", async () => {
    const split = createRepoPath("discipline-exceptions");
    assert(split.outcome === "ok");
    const moveToSplitLayout = vi.fn<ExceptionRepository["moveToSplitLayout"]>().mockReturnValue({
      outcome: "ok",
      value: { effect: "already-split", path: split.value },
    });
    const exceptionRepositoryOf = vi.fn<ExceptionRepositoryOf>().mockReturnValue({
      read: vi.fn<ExceptionRepository["read"]>(),
      add: vi.fn<ExceptionRepository["add"]>(),
      remove: vi.fn<ExceptionRepository["remove"]>(),
      moveToSplitLayout,
    });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: SPLIT_RECORDS,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        exceptionRepositoryOf,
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
    expect(exceptionRepositoryOf).toHaveBeenCalledExactlyOnceWith({ repoRoot: "/repo" });
    expect(moveToSplitLayout).toHaveBeenCalledExactlyOnceWith();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "discipline-exceptions already holds the records split: nothing to split\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 0 });
  });

  it("exits 2 with arguments-invalid when --repo is missing, reading no records", async () => {
    const exceptionRepositoryOf = vi.fn<ExceptionRepositoryOf>();
    const exists = vi.fn<FileTextPort["exists"]>();
    const writeOut = vi.fn<ProcessPort["writeOut"]>();
    const exitWith = vi.fn<ProcessPort["exitWith"]>();
    const handler = commandOf({
      tool: SPLIT_RECORDS,
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        fileText: {
          exists,
          read: vi.fn<FileTextPort["read"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
        exceptionRepositoryOf,
      },
    });

    await handler({
      process: {
        arguments: [],
        writeOut,
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith,
      },
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    });

    expect(exists).not.toHaveBeenCalled();
    expect(exceptionRepositoryOf).not.toHaveBeenCalled();
    expect(writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "load failure: arguments-invalid hone split-records needs --repo <dir>: the folder that holds disciplines.json, usually the repository root\n",
    });
    expect(exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });
});
