import { assert, describe, expect, it, vi } from "vitest";

import type {
  Symptom,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createTeamRuleSet } from "../../../domain/rule-set/rule-set-facts.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { RecordsReader } from "../../ports/records/records-reader.ts";
import type { SettingsSources } from "../../ports/settings-sources.ts";
import type { VersionTwoSettingsFile } from "../../ports/settings/settings-file-format.ts";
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
      fixtures: [],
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
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const plan = createPlannedProjection({
      settingsFile: settingsFile.value,
      command,
      repoRoot: repoRoot,
      installRoot: installRoot,
      directory: { list: vi.fn(), create: vi.fn() },
      recordsReader: { recordsReadingOf: vi.fn() },
      boundCatalogueOf: () => ({ outcome: "ok", value: { held: "none" } }),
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
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const load = vi.fn();
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const plan = createPlannedProjection({
      settingsFile: settingsFile.value,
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
          context: "catalogue",
          failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
      },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("sets a file in a declared fixture folder aside, so a config root holding only fixture files holds no checked file, naming the settings file it is handed", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({
      entries: ["src/testdata", "src/testdata/order.ts", "config/hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [testdataFolder, orderFixture, settingsFile] = paths.value;
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      eslintConfigRoots: [testdataFolder],
      conventions: {
        conventions: { ...SETTINGS.conventions.conventions, fixtures: ["testdata"] },
        declared: ["fixtures"],
      },
    };
    const plan = createPlannedProjection({
      settingsFile,
      command: {
        ...EMPTY_REPOSITORY_COMMAND,
        fileText: { ...EMPTY_REPOSITORY_COMMAND.fileText, exists: () => "present" },
        git: {
          ...EMPTY_REPOSITORY_COMMAND.git,
          trackedEntries: () => ({ outcome: "ok", value: [{ kind: "file", path: orderFixture }] }),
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
        value: { held: "catalogue", catalogue: NOTHING_CATALOGUED },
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
          context: "repository",
          failure: { kind: "config-root-untracked", root: testdataFolder, settingsFile },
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
      directory: { list: vi.fn(), create: vi.fn() },
      recordsReader: { recordsReadingOf },
      boundCatalogueOf: () => ({ outcome: "ok", value: held(hone) }),
      settingsFormat: UNUSED_SETTINGS_FORMAT,
      settingsSourcesOf: () => ({
        settingsFile: vi.fn(),
        ruleSetRoot: () => ({ outcome: "ok", value: root.value }),
        catalogue: vi
          .fn<SettingsSources["catalogue"]>()
          .mockReturnValue({ outcome: "ok", value: held(team) }),
      }),
      checkPieceSourceOf: vi.fn(),
      namedEngine: { load: vi.fn() },
    });
    const state = { state: "not-adopted" } as const;
    const settings: VersionTwoSettingsFile = {
      ...SETTINGS,
      checks: [{ address: { ruleSet: acme, check: "team-loop#loops" }, state }],
    };

    await plan({ settings, documents: [] });

    const [[request]] = recordsReadingOf.mock.calls;
    expect(request.content.catalogue.symptoms).toEqual([hone, team]);
  });
});
