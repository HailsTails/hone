import { assert, describe, expect, it, vi } from "vitest";

import type {
  Symptom,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createTeamRuleSet, TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { RecordsReader } from "../../ports/records/records-reader.ts";
import type { SettingsSources } from "../../ports/settings-sources.ts";
import type { VersionTwoSettingsFile } from "../../ports/settings/settings-file-format.ts";
import type { BoundCatalogueOf } from "../../ports/symptom-catalogue-repository.ts";
import type { VersionOneCommandRequest } from "../../ports/upgrade/version-one-command-request.ts";
import {
  type PlannedProjectionPorts,
  createPlannedProjection,
  planProjectionEntries,
} from "./planned-projection.ts";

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
      fixtures: [],
      casing: [],
      vendored: [],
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
    trackedEntries: vi.fn(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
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

const UNUSED_SETTINGS_FORMAT = {
  fileOf: vi.fn(),
  mapSettingsToDocument: vi.fn(),
  mapDocumentToText: vi.fn(),
  readLayersObjectForm: vi.fn(),
  mapEarlierFormsToDocument: vi.fn(),
  mapLayersToDocument: vi.fn(),
};

const NOTHING_CATALOGUED: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

describe("planProjectionEntries", () => {
  it("preserves writes and removal alongside the replacement configuration", () => {
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const declaration = createRepoPath("hone.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const removed = createRepoPath("hone.eslint.ts");
    assert(removed.outcome === "ok");

    const planned = planProjectionEntries([
      { kind: "write", file: projection.value, text: "export default [];" },
      { kind: "write", file: declaration.value, text: "export {};" },
      { kind: "remove", file: removed.value },
    ]);

    expect(planned).toEqual({
      entries: [
        { kind: "write", file: projection.value, text: "export default [];" },
        { kind: "write", file: declaration.value, text: "export {};" },
        { kind: "remove", file: "hone.eslint.ts" },
      ],
      projections: [{ file: projection.value, text: "export default [];" }],
    });
  });
});

const createProjectionPorts = (): Pick<
  PlannedProjectionPorts,
  "settingsFormat" | "checkPieceSourceOf"
> => ({
  settingsFormat: UNUSED_SETTINGS_FORMAT,
  checkPieceSourceOf: vi.fn(),
});

const createEmptySettingsSources = (): SettingsSources => ({
  settingsFile: vi.fn(),
  ruleSetRoot: vi.fn(),
});

describe("createPlannedProjection", () => {
  it("fails with the load failure itself when the tool's own symptom catalogue cannot be read", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const command = EMPTY_REPOSITORY_COMMAND;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const plan = createPlannedProjection({
      settingsFile: settingsFile.value,
      command,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ...createProjectionPorts(),
      recordsReader: { recordsReadingOf: vi.fn() },
      boundCatalogueOf: () => ({ outcome: "ok", value: { held: "none" } }),
      settingsSourcesOf: vi.fn(),
      namedEngine: { load: vi.fn() },
    });

    const projected = await plan({ settings: SETTINGS, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "catalogue",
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
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn();
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const plan = createPlannedProjection({
      settingsFile: settingsFile.value,
      command: EMPTY_REPOSITORY_COMMAND,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      ...createProjectionPorts(),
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
      settingsSourcesOf: createEmptySettingsSources,
      namedEngine: { load },
    });

    const projected = await plan({ settings: SETTINGS, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "catalogue",
          failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it.each<{
    readonly key: "fixtures" | "vendored";
    readonly createSetting: (folder: RepoPath) => Partial<Conventions>;
  }>([
    {
      key: "fixtures",
      createSetting: () => ({ fixtures: [{ folders: ["."], names: ["testdata"] }] }),
    },
    {
      key: "vendored",
      createSetting: (folder) => ({
        vendored: [{ folder, outsideParty: "acme", version: "2.1.0" }],
      }),
    },
  ])("refuses a config root whose only file $key sets aside", async ({ key, createSetting }) => {
    const located = { repoRoot: "/repo", installRoot: "/install" };
    assert(areAbsolutePaths(located));
    const paths = {
      testdataFolder: "src/testdata",
      orderFixture: "src/testdata/order.ts",
      settingsFile: "config/hone.config.json",
    };
    assert(areRepoPaths(paths));
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      eslintConfigRoots: [paths.testdataFolder],
      conventions: {
        conventions: {
          ...SETTINGS.conventions.conventions,
          ...createSetting(paths.testdataFolder),
        },
        declared: [key],
      },
    };
    const plan = createPlannedProjection({
      settingsFile: paths.settingsFile,
      command: {
        ...EMPTY_REPOSITORY_COMMAND,
        fileText: { ...EMPTY_REPOSITORY_COMMAND.fileText, exists: () => "present" },
        git: {
          ...EMPTY_REPOSITORY_COMMAND.git,
          trackedEntries: () => ({
            outcome: "ok",
            value: [{ kind: "file", path: paths.orderFixture }],
          }),
        },
      },
      ...located,
      ...createProjectionPorts(),
      recordsReader: {
        recordsReadingOf: () => ({
          outcome: "ok",
          value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
        }),
      },
      boundCatalogueOf: () => ({
        outcome: "ok",
        value: { held: "catalogue", catalogue: NOTHING_CATALOGUED },
      }),
      settingsSourcesOf: createEmptySettingsSources,
      namedEngine: { load: vi.fn() },
    });

    const projected = await plan({ settings, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "repository",
          failure: {
            kind: "config-root-untracked",
            root: paths.testdataFolder,
            settingsFile: paths.settingsFile,
          },
        },
      },
    });
  });

  it("refuses a casing folder git tracks no file under, naming the settings file it is handed", async () => {
    const located = { repoRoot: "/repo", installRoot: "/install" };
    assert(areAbsolutePaths(located));
    const paths = {
      gone: "packages/gone",
      order: "src/order.ts",
      settingsFile: "config/hone.config.json",
    };
    assert(areRepoPaths(paths));
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      conventions: {
        conventions: {
          ...SETTINGS.conventions.conventions,
          casing: [{ folders: [paths.gone], files: ["PascalCase"] }],
        },
        declared: ["casing"],
      },
    };
    const plan = createPlannedProjection({
      settingsFile: paths.settingsFile,
      command: {
        ...EMPTY_REPOSITORY_COMMAND,
        fileText: { ...EMPTY_REPOSITORY_COMMAND.fileText, exists: () => "present" },
        git: {
          ...EMPTY_REPOSITORY_COMMAND.git,
          trackedEntries: () => ({
            outcome: "ok",
            value: [{ kind: "file", path: paths.order }],
          }),
        },
      },
      ...located,
      ...createProjectionPorts(),
      recordsReader: {
        recordsReadingOf: () => ({
          outcome: "ok",
          value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
        }),
      },
      boundCatalogueOf: () => ({
        outcome: "ok",
        value: { held: "catalogue", catalogue: NOTHING_CATALOGUED },
      }),
      settingsSourcesOf: createEmptySettingsSources,
      namedEngine: { load: vi.fn() },
    });

    const projected = await plan({ settings, documents: [] });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "repository",
          failure: {
            kind: "convention-folder-untracked",
            key: "casing",
            folder: paths.gone,
            settingsFile: paths.settingsFile,
          },
        },
      },
    });
  });

  it("reads the records against the planned settings' content, whose catalogue holds the team's symptoms after Hone's", async () => {
    const root = createAbsoluteRoot("/install");
    assert(root.outcome === "ok");
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const hone: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "loop-keyword",
      title: "Loop keyword",
      seen: "`for` or `while`.",
      mayIndicate: [],
      breachUsuallySits: "in the unit",
      recipes: [],
      correctUses: [],
    };
    const team: Symptom = { ...hone, ruleSet: acme, name: "team-loop" };
    const loops = { name: "loops", page: "p.md", engines: [], forms: [], findingSpecifics: [] };
    const held = (symptom: Symptom) =>
      ({
        held: "catalogue",
        catalogue: { ...NOTHING_CATALOGUED, symptoms: [symptom], checks: [{ ...loops, symptom }] },
      }) as const;
    const recordsReadingOf = vi
      .fn<RecordsReader["recordsReadingOf"]>()
      .mockReturnValue({ outcome: "failed", error: [] });
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const plan = createPlannedProjection({
      settingsFile: settingsFile.value,
      command: EMPTY_REPOSITORY_COMMAND,
      repoRoot: root.value,
      installRoot: root.value,
      ...createProjectionPorts(),
      recordsReader: { recordsReadingOf },
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValueOnce({ outcome: "ok", value: held(hone) })
        .mockReturnValueOnce({ outcome: "ok", value: held(team) }),
      settingsSourcesOf: () => ({
        settingsFile: vi.fn(),
        ruleSetRoot: () => ({ outcome: "ok", value: root.value }),
      }),
      namedEngine: { load: vi.fn() },
    });
    const state = { state: "not-adopted" } as const;
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      checks: [{ address: { ruleSet: acme, check: "team-loop#loops" }, state }],
    };

    await plan({ settings, documents: [] });

    const [requestCall] = recordsReadingOf.mock.calls;
    assert.isDefined(requestCall);
    const [request] = requestCall;
    expect(request.content.symptoms).toEqual([hone, team]);
  });

  it("hands the reader each planned records document as it was written", async () => {
    const root = createAbsoluteRoot("/install");
    assert(root.outcome === "ok");
    const paths = {
      settingsFile: "hone.config.json",
      recordsFile: "hone-records/debt/loop-keyword.json",
      locationFile: "hone-records/authorised-locations/loop-keyword.json",
    };
    assert(areRepoPaths(paths));
    const debt = { file: paths.recordsFile, document: "the debt document" };
    const location = { file: paths.locationFile, document: "the location document" };
    const recordsReadingOf = vi
      .fn<RecordsReader["recordsReadingOf"]>()
      .mockReturnValue({ outcome: "failed", error: [] });
    const plan = createPlannedProjection({
      settingsFile: paths.settingsFile,
      command: EMPTY_REPOSITORY_COMMAND,
      repoRoot: root.value,
      installRoot: root.value,
      ...createProjectionPorts(),
      recordsReader: { recordsReadingOf },
      boundCatalogueOf: () => ({
        outcome: "ok",
        value: { held: "catalogue", catalogue: NOTHING_CATALOGUED },
      }),
      settingsSourcesOf: createEmptySettingsSources,
      namedEngine: { load: vi.fn() },
    });

    await plan({ settings: SETTINGS, documents: [debt, location] });
    const [requestCall] = recordsReadingOf.mock.calls;
    assert.isDefined(requestCall);
    const [request] = requestCall;

    expect(request.documents).toEqual([
      { file: "hone-records/debt/loop-keyword.json", document: "the debt document" },
      {
        file: "hone-records/authorised-locations/loop-keyword.json",
        document: "the location document",
      },
    ]);
  });
});
