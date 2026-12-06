import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../application/ports/base-reads.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitTreePort } from "../application/ports/git-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { VersionOneCommandRequest } from "../application/ports/version-one-command-request.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { repoRootOf, repositoryLocatedOf, stagesOverRepository } from "./version-two-repository.ts";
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

const UNRESOLVABLE_PATH: PathPort = {
  ...createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  resolve: ({ path }) => ({
    outcome: "failed",
    error: { kind: "working-directory-unusable", path },
  }),
};

describe("repoRootOf", () => {
  it("resolves --repo against the working directory", () => {
    const root = repoRootOf({ path: PATH, repo: "shop" });

    expect(root).toEqual({
      outcome: "ok",
      value: "/work/shop",
    });
  });

  it("is an arguments-invalid failure naming --repo when it resolves to no absolute path", () => {
    const root = repoRootOf({ path: UNRESOLVABLE_PATH, repo: "shop" });

    expect(root).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "--repo shop resolves to no absolute path" },
    });
  });
});

describe("repositoryLocatedOf", () => {
  it("gives the repository root and the install the command runs from", () => {
    const located = repositoryLocatedOf({ path: PATH, moduleUrl: MODULE_URL, repo: "/repo" });

    expect(located).toEqual({
      outcome: "ok",
      value: { repoRoot: "/repo", installRoot: "/install" },
    });
  });

  it("fails as the install-root failure when the command was not started from a file", () => {
    const located = repositoryLocatedOf({
      path: PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repo: "/repo",
    });

    expect(located).toMatchObject({
      outcome: "failed",
      error: { kind: "install-root-unresolvable" },
    });
  });
});

const commandRequestWithSpies = (): VersionOneCommandRequest => ({
  git: {
    trackedPaths: vi.fn<VersionOneCommandRequest["git"]["trackedPaths"]>(),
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

const UNREAD_BASE: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
};

describe("stagesOverRepository", () => {
  it("builds the stages over the command's ports and the located repository", () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const stages: RepositoryStages = {
      catalogue: vi.fn<VersionTwoStages["catalogue"]>(),
      settings: vi.fn<VersionTwoStages["settings"]>(),
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(UNREAD_BASE),
      records: vi.fn<VersionTwoStages["records"]>(),
      tree: vi.fn<VersionTwoStages["tree"]>(),
      engines: vi.fn<VersionTwoStages["engines"]>(),
      projections: vi.fn<VersionTwoStages["projections"]>(),
      renamed: vi.fn<VersionTwoStages["renamed"]>(),
      touched: vi.fn<VersionTwoStages["touched"]>(),
    };
    const stagesOver = vi.fn<StagesOver>().mockReturnValue(stages);
    const command = commandRequestWithSpies();
    const gitTree: GitTreePort = { pathsAt: vi.fn<GitTreePort["pathsAt"]>() };
    const recordsSourceOf = vi.fn<RecordsSourceOf>();
    const gitCommit: GitCommitPort = {
      readCommit: vi.fn<GitCommitPort["readCommit"]>(),
      readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
    };

    const built = stagesOverRepository({
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit,
        gitTree,
        directory: memory.directory,
        recordsSourceOf,
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver,
      },
      moduleUrl: MODULE_URL,
      located: { repoRoot: repoRoot, installRoot: installRoot },
    });

    expect({ built, over: stagesOver.mock.calls }).toEqual({
      built: { ...stages, base: expect.any(Function) },
      over: [
        [
          {
            ports: expect.objectContaining({
              gitCommit,
              gitTree,
              recordsSourceOf,
              git: command.git,
            }),
            locations: { repoRoot: "/repo", installRoot: "/install", moduleExtension: ".ts" },
          },
        ],
      ],
    });
  });

  it("resolves the base through the commit port, under the located repository", () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "git-failed", command: "git rev-parse", detail: "fatal: bad revision" },
    });
    const built = stagesOverRepository({
      ports: {
        ...commandRequestWithSpies(),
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
      located: { repoRoot: repoRoot, installRoot: installRoot },
    });

    const base = built.base({ request: { kind: "commit", revision: "origin/main" } });

    expect({ base, readCommit: readCommit.mock.calls }).toEqual({
      base: {
        outcome: "ok",
        value: {
          measured: "no",
          base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
        },
      },
      readCommit: [[{ repoRoot: "/repo", revision: "origin/main" }]],
    });
  });
});
