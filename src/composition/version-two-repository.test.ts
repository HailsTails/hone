import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitTreePort } from "../application/ports/git-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { VersionOneCommandRequest } from "../application/ports/upgrade/version-one-command-request.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  createRepositoryLocated,
  createRepositoryStages,
  mapLocatedToLocations,
  repoRootOf,
} from "./version-two-repository.ts";
import type { RepositoryStages, StagesOver } from "./version-two-stages.ts";

const memory: { readonly fileText: FileTextPort; readonly directory: DirectoryPort } = {
  fileText: {
    exists: () => "absent",
    read: ({ path }) => ({
      outcome: "failed",
      error: { kind: "unreadable", path, detail: "absent" },
    }),
    write: () => ({ outcome: "ok", value: undefined }),
  },
  directory: {
    list: () => ({ outcome: "ok", value: [] }),
    create: () => ({ outcome: "ok", value: undefined }),
  },
};

const emptyProcess: ProcessPort = {
  arguments: [],
  writeOut: () => undefined,
  writeError: () => undefined,
  exitWith: () => undefined,
};

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const MODULE_URL = "file:///install/src/hone.ts";

describe("repoRootOf", () => {
  it("resolves --repo against the working directory", () => {
    const root = repoRootOf({ path: PATH, repo: "shop" });

    expect(root).toEqual({
      outcome: "ok",
      value: "/work/shop",
    });
  });

  it("is an arguments-invalid failure naming --repo when it resolves to no absolute path", () => {
    const unresolvablePath: PathPort = {
      ...createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      resolve: ({ path }) => ({
        outcome: "failed",
        error: { kind: "working-directory-unusable", path },
      }),
    };

    const root = repoRootOf({ path: unresolvablePath, repo: "shop" });

    expect(root).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", problem: { kind: "repo-unresolvable", given: "shop" } },
    });
  });
});

describe("createRepositoryLocated", () => {
  it.each([
    { entry: "command", moduleUrl: MODULE_URL },
    { entry: "api", moduleUrl: "file:///install/src/rule-set.ts" },
  ] as const)(
    "gives the repository root and the install the $entry entry runs from",
    ({ entry, moduleUrl }) => {
      const located = createRepositoryLocated({ path: PATH, moduleUrl, repo: "/repo", entry });

      expect(located).toEqual({
        outcome: "ok",
        value: { repoRoot: "/repo", installRoot: "/install" },
      });
    },
  );

  it("fails as the install-root failure when the command was not started from a file", () => {
    const located = createRepositoryLocated({
      path: PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repo: "/repo",
      entry: "command",
    });

    expect(located).toEqual({
      outcome: "failed",
      error: {
        kind: "install-root-unresolvable",
        url: "https://example.com/tool-command.js",
        cause: { kind: "entry-unresolved", detail: "the text is not a file: URL" },
      },
    });
  });
});

describe("mapLocatedToLocations", () => {
  it("gives the located roots with the module extension of the entry's own file", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const locations = mapLocatedToLocations({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      moduleUrl: "file:///install/dist/rule-set.js",
    });

    expect(locations).toEqual({
      repoRoot: "/repo",
      installRoot: "/install",
      moduleExtension: ".js",
    });
  });
});

const createCommandRequestWithSpies = (): VersionOneCommandRequest => ({
  git: {
    trackedEntries: vi.fn<VersionOneCommandRequest["git"]["trackedEntries"]>(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
    changedSince: vi.fn<VersionOneCommandRequest["git"]["changedSince"]>(),
    textInBase: vi.fn<VersionOneCommandRequest["git"]["textInBase"]>(),
    renamedSince: vi.fn<VersionOneCommandRequest["git"]["renamedSince"]>(),
  },
  process: emptyProcess,
  path: PATH,
  fileText: memory.fileText,
  modules: { load: vi.fn<VersionOneCommandRequest["modules"]["load"]>() },
  exceptionRepositoryOf: vi.fn<VersionOneCommandRequest["exceptionRepositoryOf"]>(),
  exceptionEntryParser: {
    parseExceptionEntries:
      vi.fn<VersionOneCommandRequest["exceptionEntryParser"]["parseExceptionEntries"]>(),
    importedEntriesIn:
      vi.fn<VersionOneCommandRequest["exceptionEntryParser"]["importedEntriesIn"]>(),
    importSourcesOf: vi.fn<VersionOneCommandRequest["exceptionEntryParser"]["importSourcesOf"]>(),
  },
  selectionRepositoryOf: vi.fn<VersionOneCommandRequest["selectionRepositoryOf"]>(),
  shownPathOfRepository: vi.fn<VersionOneCommandRequest["shownPathOfRepository"]>(),
  moduleUrl: MODULE_URL,
});

describe("createRepositoryStages", () => {
  it("builds the stages over the command's ports and the located repository", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const stages: RepositoryStages = {
      catalogue: vi.fn<VersionTwoStages["catalogue"]>(),
      settings: vi.fn<VersionTwoStages["settings"]>(),
      reads: vi.fn<VersionTwoStages["reads"]>(),
      records: vi.fn<VersionTwoStages["records"]>(),
      notInGit: () => [],
      tree: vi.fn<VersionTwoStages["tree"]>(),
      engines: vi.fn<VersionTwoStages["engines"]>(),
      projections: vi.fn<VersionTwoStages["projections"]>(),
      renamed: vi.fn<VersionTwoStages["renamed"]>(),
      touched: vi.fn<VersionTwoStages["touched"]>(),
    };
    const stagesOver = vi.fn<StagesOver>().mockReturnValue(stages);
    const command = createCommandRequestWithSpies();
    const gitTree: GitTreePort = { pathsAt: vi.fn<GitTreePort["pathsAt"]>() };
    const recordsSourceOf = vi.fn<RecordsSourceOf>();
    const gitCommit: GitCommitPort = {
      readCommit: vi.fn<GitCommitPort["readCommit"]>(),
      readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
    };

    const ports = {
      ...command,
      namedEngine: { load: vi.fn() },
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
      gitCommit,
      gitTree,
      directory: memory.directory,
      recordsSourceOf,
      settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
      stagesOver,
    };

    const built = createRepositoryStages({
      ports,
      moduleUrl: MODULE_URL,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
    });

    expect({ built, over: stagesOver.mock.calls }).toEqual({
      built: { ...stages, base: expect.any(Function) },
      over: [
        [
          {
            ports,
            locations: { repoRoot: "/repo", installRoot: "/install", moduleExtension: ".ts" },
          },
        ],
      ],
    });
  });

  it("resolves the base through the commit port, under the located repository", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git rev-parse",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
      },
    });
    const built = createRepositoryStages({
      ports: {
        ...createCommandRequestWithSpies(),
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>() },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: memory.directory,
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: vi.fn<StagesOver>(),
      },
      moduleUrl: MODULE_URL,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
    });

    const base = built.base({ request: { kind: "commit", revision: "origin/main" } });

    expect({ base, readCommit: readCommit.mock.calls }).toEqual({
      base: {
        outcome: "ok",
        value: {
          measured: "no",
          base: {
            state: "git-failed",
            revision: "origin/main",
            failure: {
              kind: "git-failed",
              command: "git rev-parse",
              fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
            },
          },
        },
      },
      readCommit: [[{ repoRoot: "/repo", revision: "origin/main" }]],
    });
  });
});
