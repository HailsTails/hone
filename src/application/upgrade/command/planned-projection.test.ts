import { assert, describe, expect, it, vi } from "vitest";

import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { VersionTwoSettingsFile } from "../../ports/settings/settings-file-format.ts";
import type { BoundCatalogueOf } from "../../ports/symptom-catalogue-repository.ts";
import type { VersionOneCommandRequest } from "../../ports/version-one-command-request.ts";
import { createPlannedProjection, planProjectionEntries } from "./planned-projection.ts";

const SETTINGS: VersionTwoSettingsFile = {
  exclude: [],
  ruleSets: [],
  checks: [],
  checkSettings: [],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: {
    conventions: {
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    },
    declared: [],
  },
};

const PATH: PathPort = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/install/rules"),
  joinRepository: vi.fn(),
  relative: vi.fn(),
  directoryOf: vi.fn(),
  repositoryDirectoryOf: vi.fn(),
  resolve: vi.fn(),
  fromFileUrl: vi.fn(),
};

const EMPTY_REPOSITORY_COMMAND: VersionOneCommandRequest = {
  process: {
    arguments: [],
    writeOut: () => undefined,
    writeError: () => undefined,
    exitWith: () => undefined,
  },
  path: PATH,
  fileText: {
    exists: () => "absent",
    read: ({ path }) => ({
      outcome: "failed",
      error: { kind: "unreadable", path, detail: "absent" },
    }),
    write: () => ({ outcome: "ok", value: undefined }),
  },
  modules: { load: vi.fn() },
  git: {
    trackedPaths: vi.fn(),
    changedSince: vi.fn(),
    textInBase: vi.fn(),
    renamedSince: vi.fn(),
  },
  exceptionRepositoryOf: vi.fn(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn(),
    importedEntriesIn: vi.fn(),
    importSourcesOf: vi.fn(),
  },
  selectionRepositoryOf: vi.fn(),
  shownPathOfRepository: vi.fn(),
  moduleUrl: "file:///install/src/hone.ts",
};

const UNUSED_SETTINGS_FORMAT = { fileOf: vi.fn(), documentOf: vi.fn(), textOf: vi.fn() };

const NOTHING_CATALOGUED: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

const NO_CATALOGUE: BoundCatalogueOf = () => ({ outcome: "ok", value: { held: "none" } });

describe("planProjectionEntries", () => {
  it("preserves writes and removal alongside the replacement configuration", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.eslint.d.mts", "hone.eslint.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, declaration, removed] = paths.value;

    const planned = planProjectionEntries([
      { kind: "write", file: projection, text: "export default [];" },
      { kind: "write", file: declaration, text: "export {};" },
      { kind: "remove", file: removed },
    ]);

    expect(planned).toEqual({
      entries: [
        { kind: "write", file: projection, text: "export default [];" },
        { kind: "write", file: declaration, text: "export {};" },
        { kind: "remove", file: "hone.eslint.ts" },
      ],
      projections: [{ file: projection, text: "export default [];" }],
    });
  });
});

describe("createPlannedProjection", () => {
  it("fails with the load failure itself when the tool's own symptom catalogue cannot be read", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const command = EMPTY_REPOSITORY_COMMAND;
    const plan = createPlannedProjection({
      command,
      repoRoot: repoRoot,
      installRoot: installRoot,
      directory: { list: vi.fn(), create: vi.fn() },
      recordsReader: { recordsReadingOf: vi.fn() },
      boundCatalogueOf: NO_CATALOGUE,
      settingsFormat: UNUSED_SETTINGS_FORMAT,
      settingsSourcesOf: vi.fn(),
      checkPieceSourceOf: vi.fn(),
      namedEngine: { load: vi.fn() },
    });

    const projected = await plan({ settings: SETTINGS, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "shared",
          failure: {
            kind: "catalogue-not-read",
            path: "/install/rules",
            reason: { reason: "absent" },
          },
        },
      },
    });
    expect(PATH.join).toHaveBeenCalledWith({ segments: ["/install", "rules"] });
  });

  it("fails naming the symptom a check names and no catalogue holds, and loads no engine", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const load = vi.fn();
    const plan = createPlannedProjection({
      command: EMPTY_REPOSITORY_COMMAND,
      repoRoot: repoRoot,
      installRoot: installRoot,
      directory: { list: vi.fn(), create: vi.fn() },
      recordsReader: { recordsReadingOf: vi.fn() },
      boundCatalogueOf: () => ({
        outcome: "ok",
        value: {
          held: "catalogue",
          catalogue: {
            ...NOTHING_CATALOGUED,
            checks: [
              {
                name: "loops",
                symptom: { ruleSet: "hone", name: "loop-keyword" },
                page: "loop-keyword/loops.md",
                engines: [{ name: "walker" }],
                forms: [],
                findingSpecifics: [],
              },
            ],
          },
        },
      }),
      settingsFormat: UNUSED_SETTINGS_FORMAT,
      settingsSourcesOf: vi.fn().mockReturnValue({
        settingsFile: vi.fn(),
        ruleSetRoot: vi.fn(),
        catalogue: vi.fn(),
      }),
      checkPieceSourceOf: vi.fn(),
      namedEngine: { load },
    });

    const projected = await plan({ settings: SETTINGS, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "shared",
          failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("sets a file in a declared fixture folder aside, so a config root holding only fixture files holds no checked file", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({
      entries: ["src/testdata", "src/testdata/order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [testdataFolder, orderFixture] = paths.value;
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      eslintConfigRoots: [testdataFolder],
      conventions: {
        conventions: { ...SETTINGS.conventions.conventions, fixtures: ["testdata"] },
        declared: ["fixtures"],
      },
    };
    const plan = createPlannedProjection({
      command: {
        ...EMPTY_REPOSITORY_COMMAND,
        fileText: { ...EMPTY_REPOSITORY_COMMAND.fileText, exists: () => "present" },
        git: {
          ...EMPTY_REPOSITORY_COMMAND.git,
          trackedPaths: () => ({ outcome: "ok", value: [orderFixture] }),
        },
      },
      repoRoot,
      installRoot,
      directory: { list: vi.fn(), create: vi.fn() },
      recordsReader: {
        recordsReadingOf: () => ({
          outcome: "ok",
          value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
        }),
      },
      boundCatalogueOf: () => ({
        outcome: "ok",
        value: {
          held: "catalogue",
          catalogue: NOTHING_CATALOGUED,
        },
      }),
      settingsFormat: UNUSED_SETTINGS_FORMAT,
      settingsSourcesOf: vi.fn().mockReturnValue({
        settingsFile: vi.fn(),
        ruleSetRoot: vi.fn(),
        catalogue: vi.fn(),
      }),
      checkPieceSourceOf: vi.fn(),
      namedEngine: { load: vi.fn() },
    });

    const projected = await plan({ settings, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "shared",
          failure: { kind: "config-root-untracked", root: testdataFolder },
        },
      },
    });
  });
});
