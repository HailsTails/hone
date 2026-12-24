import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRun } from "../../application/ports/engine/engine-run.ts";
import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../../application/ports/file-system/entry-kind-port.ts";
import type { FileCreationPort } from "../../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../../application/ports/git-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type {
  RecordsOnDiskOf,
  VersionOneRead,
  VersionOneReadOf,
} from "../../application/ports/records/version-one-reading.ts";
import type { RunSettingsOf } from "../../application/ports/selection/selection-repository.ts";
import type { SettingsListEditor } from "../../application/ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../../application/ports/settings/settings-text.ts";
import type { TeamNameMissing } from "../../application/ports/upgrade/plan-refusal.ts";
import type { ProofCarriedOver } from "../../application/ports/upgrade/proof-outcome.ts";
import type { ProofRunsOf } from "../../application/ports/upgrade/proof-runs.ts";
import type {
  ImportsRewrittenOf,
  VersionOneTeamClause,
  VersionOneTeamLayout,
} from "../../application/ports/upgrade/version-one-team-layout.ts";
import type { VersionOneCommandPorts } from "../../application/ports/version-one-command-request.ts";
import type { NamedSettingsReading } from "../../application/run/settings/read-settings.ts";
import { createCatalogueName } from "../../domain/language-layer/catalogue-name.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Symptom,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
  type UpgradeCatalogue,
} from "../../domain/records/upgrade/version-one-clauses.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET, createMemberClauseIndex } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../domain/rule-set/identifier-types.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FoundTreeReach } from "./record-commands.ts";
import {
  createUpgradeBeforeInput,
  type UpgradeInput,
  type UpgradePorts,
  runUpgrade,
} from "./run-upgrade-command.ts";

const REPO_ROOT = "/repo";
const INSTALL_ROOT = "/install";

const SELECTION_ABSENT: LoadFailure = { kind: "selection-absent", repo: "/repo" };

const SETTINGS_READ: ReturnType<RunSettingsOf> = {
  outcome: "ok",
  value: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
};

const createListingGit = (request: {
  readonly tracked: ReturnType<GitPort["trackedPaths"]>;
}): GitPort => ({
  trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue(request.tracked),
  changedSince: vi.fn(),
  textInBase: vi.fn(),
  renamedSince: vi.fn(),
});

const commandOver = (request: {
  readonly git: GitPort;
  readonly path?: Partial<PathPort> | undefined;
}): VersionOneCommandPorts => ({
  path: {
    join: vi.fn(),
    joinRepository: vi.fn(),
    relative: vi.fn(),
    directoryOf: vi.fn(),
    repositoryDirectoryOf: vi.fn(),
    resolve: vi.fn(),
    fromFileUrl: vi.fn(),
    ...request.path,
  },
  fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
  modules: { load: vi.fn() },
  git: request.git,
  exceptionRepositoryOf: vi.fn(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn(),
    importedEntriesIn: vi.fn(),
    importSourcesOf: vi.fn(),
  },
  selectionRepositoryOf: vi.fn(),
  shownPathOfRepository: vi.fn(),
  moduleUrl: "file:///install/src/hone.ts",
});

const PORTS: UpgradePorts = {
  recordsReader: { recordsReadingOf: vi.fn() },
  boundCatalogueOf: vi.fn(),
  settingsFormat: {
    fileOf: vi.fn(),
    mapSettingsToDocument: vi.fn(),
    mapDocumentToText: vi.fn(),
    readLayersObjectForm: vi.fn(),
    mapLayersToDocument: vi.fn(),
  },
  settingsSourcesOf: vi.fn(),
  checkPieceSourceOf: vi.fn(),
  namedEngine: { load: vi.fn() },
  versionOneProjectionOf: vi.fn(),
  directory: { list: vi.fn(), create: vi.fn() },
  fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
  fileRemoval: { remove: vi.fn() },
  directoryRemoval: { removeEmpty: vi.fn() },
  entryKind: { kindOf: vi.fn() },
  mapLoadFailureToDetail: vi.fn(),
  recordsEditor: {
    documentsWithAdded: vi.fn(),
    placeOfAddition: vi.fn(),
    documentsWithRepointed: vi.fn(),
    mapRecountsToDocuments: vi.fn(),
    documentsWithRemoved: vi.fn(),
    replaceRecord: vi.fn(),
  },
};

const TRACKED: ReturnType<GitPort["trackedPaths"]> = { outcome: "ok", value: [] };

const createVersionOneRead = (request: {
  readonly exclude: RepoPath;
  readonly settings: RepoPath;
}): VersionOneRead => ({
  reading: {
    selection: {
      version: 1,
      ruleSets: [],
      clauses: createMemberClauseIndex({ members: [] }),
      exclude: [request.exclude],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "required",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: createMemberClauseIndex({ members: [] }),
      checkEditions: "pinned",
    },
    stated: [],
    layoutText: "{}",
    heads: [],
  },
  versionOneFiles: {
    recordsFiles: [],
    recordsFolders: [],
    recordsRoot: { kind: "repository" },
    settings: request.settings,
  },
});

const RECORDS_ON_DISK: ReturnType<RecordsOnDiskOf> = {
  outcome: "ok",
  value: { files: [], folders: [], root: { kind: "repository" } },
};

const CONFIG_ABSENT_REACH = {
  stages: {
    catalogue: () => ({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    }),
    settings: vi.fn(),
    base: vi.fn(),
    reads: vi.fn(),
    records: vi.fn(),
    tree: vi.fn(),
    engines: vi.fn(),
    projections: vi.fn(),
    renamed: vi.fn(),
    touched: vi.fn(),
  },
  recordsSourceFor: vi.fn(),
} satisfies FoundTreeReach;

const FOUND_TREE_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  namedBans: [],
  checks: [],
};

const FOUND_TREE_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: FOUND_TREE_CATALOGUE }],
});

const FOUND_TREE_SETTINGS: NamedSettingsReading = {
  available: [],
  selection: {
    selected: [],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  content: FOUND_TREE_CONTENT,
  notes: [],
};

const TOOL_CATALOGUE: ToolUpgradeCatalogue = {
  catalogue: FOUND_TREE_CATALOGUE,
  versionOneClauses: createMemberClauseIndex({ members: [] }),
};

const EMPTY_TREE_REACH = {
  stages: {
    catalogue: () => ({ outcome: "ok", value: FOUND_TREE_CATALOGUE }),
    settings: () => ({ outcome: "ok", value: FOUND_TREE_SETTINGS }),
    base: () => ({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
    reads: () => ({
      records: vi.fn(),
      renamed: vi.fn(),
      changes: vi.fn(),
      comparability: vi.fn(),
      changedFiles: vi.fn(),
      landing: vi.fn(),
    }),
    records: () => ({
      outcome: "ok",
      value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
    }),
    tree: () => ({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    }),
    engines: () => Promise.resolve({ outcome: "ok", value: [] }),
    projections: vi.fn(),
    renamed: () => ({ measured: "yes", renamed: new Map() }),
    touched: () => ({ measured: "yes", paths: new Set() }),
  },
  recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: [] }), readAt: vi.fn() }),
} satisfies FoundTreeReach;

const createUnmatchedExcludeReach = (excluded: RepoPath): FoundTreeReach => ({
  stages: {
    ...EMPTY_TREE_REACH.stages,
    tree: () => ({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [excluded],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    }),
  },
  recordsSourceFor: EMPTY_TREE_REACH.recordsSourceFor,
});

const createUpgradeInput = ({
  paths,
  git = createListingGit({ tracked: TRACKED }),
  ...request
}: Partial<UpgradeInput> & {
  readonly git?: GitPort | undefined;
  readonly path?: Partial<PathPort> | undefined;
  readonly located: { readonly repoRoot: AbsolutePath; readonly installRoot: AbsolutePath };
  readonly paths: {
    readonly recordsFolder: RepoPath;
    readonly settingsFile: RepoPath;
    readonly projectionFile: RepoPath;
    readonly vendor: RepoPath;
    readonly versionOneSettings: RepoPath;
  };
}): UpgradeInput => {
  const versionOneRead = createVersionOneRead({
    exclude: paths.vendor,
    settings: paths.versionOneSettings,
  });
  return {
    command: commandOver({ git, path: request.path }),
    ports: PORTS,
    measureVersionOne: vi.fn<UpgradeInput["measureVersionOne"]>(),
    recordsFolder: paths.recordsFolder,
    runSettingsOf: vi.fn<RunSettingsOf>().mockReturnValue(SETTINGS_READ),
    settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
    settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    readToolCatalogue: () => ({ outcome: "ok", value: TOOL_CATALOGUE }),
    readTeamCatalogues: () => ({ outcome: "ok", value: [] }),
    versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [] }),
    createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>(),
    importsRewriterOf: vi
      .fn<UpgradeInput["importsRewriterOf"]>()
      .mockResolvedValue({ outcome: "ok", value: vi.fn<ImportsRewrittenOf>() }),
    recordsOnDiskOf: () => RECORDS_ON_DISK,
    versionOneReadOf: () => ({ outcome: "ok", value: versionOneRead }),
    proofRunsOf: vi.fn(),
    proofOf: vi.fn(),
    foundTreeReach: vi.fn(),
    pointers: {
      showPage: ({ target }) => target,
      pruneCommand: "hone prune-debt --repo /repo",
      projectCommand: "hone project --repo /repo",
    },
    settingsFile: paths.settingsFile,
    versionOneProjectionFile: paths.projectionFile,
    ...request,
  };
};

const createTeamLayout = (request: {
  readonly acme: RuleSetName;
  readonly team: {
    readonly folder: RepoPath;
    readonly names: RepoPath;
    readonly versionOneFile: RepoPath;
  };
}): VersionOneTeamLayout => ({
  ruleSet: { name: request.acme },
  location: { location: "folder", path: request.team.folder },
  namesFile: request.team.names,
  clauses: [],
  definitions: [
    { kind: "principle", name: "repository-ready", title: "Ready", facts: {}, refers: [] },
  ],
  versionOneFiles: [request.team.versionOneFile],
});

const createConsoleLayout = (request: {
  readonly acme: RuleSetName;
  readonly team: Parameters<typeof createTeamLayout>[0]["team"];
  readonly console: ClauseAddress;
  readonly pieces: VersionOneTeamClause["pieces"];
}): VersionOneTeamLayout => ({
  ...createTeamLayout(request),
  clauses: [
    {
      clause: request.console,
      naming: { naming: "unnamed" },
      summary: "no direct console output",
      anchor: { kind: "file" },
      exceptions: "allowed",
      cases: { flag: [], allow: [] },
      pieces: request.pieces,
    },
  ],
});

const createRefusedProof = (file: RepoPath) =>
  vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue({
    outcome: "failed",
    error: {
      kind: "unplaceable-path",
      file,
      unrestored: [],
      removedByVersionOne: [],
    },
  });

const TEAM_PROJECTION_WRITES = [
  [
    {
      written: [
        "acme/rules/principles/repository-ready.md",
        "acme/rules/principles/repository-ready.json",
        "acme/rules/version-one-names.json",
        "hone.eslint.d.mts",
      ],
      removed: ["acme/rules/ACME-1/discipline.json", "acme/version-two-names.json"],
    },
  ],
];

const EMPTY_PROOF: ProofCarriedOver = {
  written: [],
  replaced: [],
  removed: { files: [], folders: [] },
  records: [],
  commandsDone: {
    removedCarried: [],
    recordedDebt: [],
    prunedDebt: [],
    prunedRecords: [],
    recountedDebt: [],
    projected: [],
  },
};

const PROOF_CARRIED = { outcome: "ok", value: EMPTY_PROOF } as const;

describe("runUpgrade", () => {
  it("stops on the run settings' load failure and lists no tracked files", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const git = createListingGit({ tracked: TRACKED });

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        git,
        runSettingsOf: vi
          .fn<RunSettingsOf>()
          .mockReturnValue({ outcome: "failed", error: SELECTION_ABSENT }),
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: { stopped: "load-failed", failure: SELECTION_ABSENT },
    });
    expect(git.trackedPaths).not.toHaveBeenCalled();
  });

  it("stops on a git failure when the tracked files cannot be listed", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const git = createListingGit({
      tracked: {
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a git repository" },
      },
    });

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        git,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: {
        stopped: "load-failed",
        failure: {
          kind: "git-failed",
          detail: { kind: "unconverted", text: "git ls-files: not a git repository" },
        },
      },
    });
  });

  it("stops on the shipped catalogue's load failure and reads no records", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const recordsOnDiskOf = vi.fn<RecordsOnDiskOf>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
        recordsOnDiskOf,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: { stopped: "load-failed", failure: SELECTION_ABSENT },
    });
    expect(recordsOnDiskOf).not.toHaveBeenCalled();
  });

  it("refuses when the version 1 records cannot be read", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const recordsOnDiskOf = vi.fn<RecordsOnDiskOf>().mockReturnValue({
      outcome: "ok",
      value: { files: [], folders: [], root: { kind: "repository" } },
    });
    const versionOneReadOf = vi.fn<VersionOneReadOf>().mockReturnValue({
      outcome: "failed",
      error: { kind: "version-one-unreadable", failure: SELECTION_ABSENT },
    });

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        recordsOnDiskOf,
        versionOneReadOf,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: { kind: "version-one-unreadable", failure: SELECTION_ABSENT },
      },
    });
  });

  it("stops on a team rule set's load failure before the proof", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        versionOneTeamLayoutsOf: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
        proofOf,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: { stopped: "load-failed", failure: SELECTION_ABSENT },
    });
    expect(proofOf).not.toHaveBeenCalled();
  });

  it("stops on the load failure of the TypeScript that rewrites a team's moved imports, before the proof", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const pieceFolder = createRepoPath("acme/mechanisms/audit/ACME-1");
    assert(pieceFolder.outcome === "ok");
    const pieceModule = createRepoPath("console.ts");
    assert(pieceModule.outcome === "ok");
    const piecedLayout = createConsoleLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
      console: consoleClause.value,
      pieces: [
        {
          mechanism: "walker",
          settings: { module: "console.ts" },
          checkSettings: {},
          editions: { declared: [edition], default: edition, latest: edition },
          folder: pieceFolder.value,
          module: pieceModule.value,
          files: [{ file: pieceModule.value, text: "export const check = {};\n" }],
        },
      ],
    });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [piecedLayout] }),
        importsRewriterOf: vi
          .fn<UpgradeInput["importsRewriterOf"]>()
          .mockResolvedValue({ outcome: "failed", error: SELECTION_ABSENT }),
        proofOf,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: { stopped: "load-failed", failure: SELECTION_ABSENT },
    });
    expect(proofOf).not.toHaveBeenCalled();
  });

  it("refuses a team rule set with an unnamed clause before the proof, naming the clause and its names file, loading no import rewriter for a set with no piece folder", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();
    const importsRewriterOf = vi.fn<UpgradeInput["importsRewriterOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        versionOneTeamLayoutsOf: () => ({
          outcome: "ok",
          value: [
            createConsoleLayout({
              acme: acme.value,
              team: {
                folder: folder.value,
                names: names.value,
                versionOneFile: versionOneFile.value,
              },
              console: consoleClause.value,
              pieces: [],
            }),
          ],
        }),
        importsRewriterOf,
        proofOf,
      }),
    );

    expect(upgrade).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "plan-refused",
          refusal: {
            kind: "team-names-missing",
            missing: [
              {
                missing: "clause",
                clause: consoleClause.value,
                namesFile: "acme/version-two-names.json",
              },
            ],
          },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
    expect(proofOf).not.toHaveBeenCalled();
    expect(importsRewriterOf).not.toHaveBeenCalled();
  });

  describe("reading mentions once the proof is decided", () => {
    it("reads every tracked file, the version 1 exclude included, and returns what they mention when the proof is ok", async () => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL_ROOT);
      assert(installRoot.outcome === "ok");
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const projectionFile = createRepoPath("disciplines.eslint.mjs");
      assert(projectionFile.outcome === "ok");
      const vendor = createRepoPath("vendor");
      assert(vendor.outcome === "ok");
      const versionOneSettings = createRepoPath("disciplines.json");
      assert(versionOneSettings.outcome === "ok");
      const tracked = everyOk({
        entries: ["package.json", "vendor/x.md"] as const,
        resolve: createRepoPath,
      });
      assert(tracked.outcome === "ok");
      const git = createListingGit({ tracked });
      const read = vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '"lint": "cat disciplines.json"' })
        .mockReturnValueOnce({ outcome: "ok", value: "see disciplines.eslint.d.mts" });
      const join = vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce("/repo/package.json")
        .mockReturnValueOnce("/repo/vendor/x.md");
      const proofOf = vi.fn().mockResolvedValue({ outcome: "ok", value: EMPTY_PROOF });
      const command = commandOver({ git, path: { join } });

      const upgrade = await runUpgrade(
        createUpgradeInput({
          located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
          paths: {
            recordsFolder: recordsFolder.value,
            settingsFile: settingsFile.value,
            projectionFile: projectionFile.value,
            vendor: vendor.value,
            versionOneSettings: versionOneSettings.value,
          },
          git,
          command: { ...command, fileText: { ...command.fileText, read } },
          proofOf,
        }),
      );

      expect(upgrade).toEqual({
        outcome: "ok",
        value: {
          ...EMPTY_PROOF,
          mentions: [
            { file: "package.json", line: 1 },
            { file: "vendor/x.md", line: 1 },
          ],
          unread: [],
        },
      });
      expect(read.mock.calls).toEqual([
        [{ path: "/repo/package.json" }],
        [{ path: "/repo/vendor/x.md" }],
      ]);
    });

    it("reads no tracked file when the proof is refused", async () => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL_ROOT);
      assert(installRoot.outcome === "ok");
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const projectionFile = createRepoPath("disciplines.eslint.mjs");
      assert(projectionFile.outcome === "ok");
      const vendor = createRepoPath("vendor");
      assert(vendor.outcome === "ok");
      const versionOneSettings = createRepoPath("disciplines.json");
      assert(versionOneSettings.outcome === "ok");
      const packageJson = createRepoPath("package.json");
      assert(packageJson.outcome === "ok");
      const git = createListingGit({ tracked: { outcome: "ok", value: [packageJson.value] } });
      const read = vi.fn<FileTextPort["read"]>();
      const proofOf = vi.fn().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: packageJson.value,
          unrestored: [],
          removedByVersionOne: [],
        },
      });
      const command = commandOver({ git });

      const upgrade = await runUpgrade(
        createUpgradeInput({
          located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
          paths: {
            recordsFolder: recordsFolder.value,
            settingsFile: settingsFile.value,
            projectionFile: projectionFile.value,
            vendor: vendor.value,
            versionOneSettings: versionOneSettings.value,
          },
          git,
          command: { ...command, fileText: { ...command.fileText, read } },
          proofOf,
        }),
      );

      expect(upgrade).toEqual({
        outcome: "failed",
        error: {
          stopped: "refused",
          failure: {
            kind: "unplaceable-path",
            file: "package.json",
            unrestored: [],
            removedByVersionOne: [],
          },
        },
      });
      expect(read).not.toHaveBeenCalled();
    });
  });
  describe("the proof's effects", () => {
    const OK = { outcome: "ok", value: undefined } as const;

    const ORACLE_FAILED = {
      outcome: "failed",
      error: {
        kind: "oracle-failed",
        failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
        unrestored: [],
        removedByVersionOne: [],
      },
    } as const;

    it("applies each kind of effect through the ports the upgrade was given", async () => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL_ROOT);
      assert(installRoot.outcome === "ok");
      const folder = createAbsoluteRoot("/repo/hone-records");
      assert(folder.outcome === "ok");
      const file = createAbsoluteRoot("/repo/hone.config.json");
      assert(file.outcome === "ok");
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const projectionFile = createRepoPath("disciplines.eslint.mjs");
      assert(projectionFile.outcome === "ok");
      const vendor = createRepoPath("vendor");
      assert(vendor.outcome === "ok");
      const versionOneSettings = createRepoPath("disciplines.json");
      assert(versionOneSettings.outcome === "ok");
      const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
      const write = vi.fn<FileTextPort["write"]>().mockReturnValue(OK);
      const create = vi.fn<DirectoryPort["create"]>().mockReturnValue(OK);
      const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] });
      const createNew = vi.fn<FileCreationPort["createNew"]>().mockReturnValue(OK);
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK);
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(OK);
      const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(ORACLE_FAILED);

      await runUpgrade(
        createUpgradeInput({
          located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
          paths: {
            recordsFolder: recordsFolder.value,
            settingsFile: settingsFile.value,
            projectionFile: projectionFile.value,
            vendor: vendor.value,
            versionOneSettings: versionOneSettings.value,
          },
          command: { ...command, fileText: { ...command.fileText, write } },
          ports: {
            ...PORTS,
            directory: { list, create },
            fileCreation: { createNew },
            fileRemoval: { remove },
            directoryRemoval: { removeEmpty },
          },
          proofOf,
        }),
      );
      const proofRequestCall = proofOf.mock.calls[0];
      assert.isDefined(proofRequestCall);
      const [proofRequest] = proofRequestCall;
      proofRequest.effects.apply({
        effects: [
          { kind: "create-directory", path: folder.value },
          { kind: "create-file", path: file.value, text: "settings" },
          { kind: "replace-file", path: file.value, text: "new", original: "old" },
          { kind: "remove-file", path: file.value },
          { kind: "remove-directory-if-empty", path: folder.value },
        ],
      });

      expect([
        create.mock.calls,
        createNew.mock.calls,
        write.mock.calls,
        remove.mock.calls,
        list.mock.calls,
        removeEmpty.mock.calls,
      ]).toEqual([
        [[{ path: folder.value }]],
        [[{ path: file.value, text: "settings" }]],
        [[{ path: file.value, text: "new" }]],
        [[{ path: file.value }]],
        [[{ path: folder.value }]],
        [[{ path: folder.value }]],
      ]);
    });

    it("undoes each kind of write through the ports the upgrade was given", async () => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL_ROOT);
      assert(installRoot.outcome === "ok");
      const folder = createAbsoluteRoot("/repo/hone-records");
      assert(folder.outcome === "ok");
      const file = createAbsoluteRoot("/repo/hone.config.json");
      assert(file.outcome === "ok");
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const projectionFile = createRepoPath("disciplines.eslint.mjs");
      assert(projectionFile.outcome === "ok");
      const vendor = createRepoPath("vendor");
      assert(vendor.outcome === "ok");
      const versionOneSettings = createRepoPath("disciplines.json");
      assert(versionOneSettings.outcome === "ok");
      const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
      const write = vi.fn<FileTextPort["write"]>().mockReturnValue(OK);
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK);
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(OK);
      const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(ORACLE_FAILED);

      await runUpgrade(
        createUpgradeInput({
          located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
          paths: {
            recordsFolder: recordsFolder.value,
            settingsFile: settingsFile.value,
            projectionFile: projectionFile.value,
            vendor: vendor.value,
            versionOneSettings: versionOneSettings.value,
          },
          command: { ...command, fileText: { ...command.fileText, write } },
          ports: { ...PORTS, fileRemoval: { remove }, directoryRemoval: { removeEmpty } },
          proofOf,
        }),
      );
      const proofRequestCall = proofOf.mock.calls[0];
      assert.isDefined(proofRequestCall);
      const [proofRequest] = proofRequestCall;

      const undo = proofRequest.effects.undo({
        writes: [
          { kind: "file-replaced", path: file.value, original: "old" },
          { kind: "file-created", path: file.value },
          { kind: "directory-created", path: folder.value },
        ],
      });

      expect(undo).toEqual([]);
      expect([write.mock.calls, remove.mock.calls, removeEmpty.mock.calls]).toEqual([
        [[{ path: file.value, text: "old" }]],
        [[{ path: file.value }]],
        [[{ path: folder.value }]],
      ]);
    });
  });

  it("hands the version 1 projection port the version 1 projection file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
    const versionOneProjectionOf = vi
      .fn<UpgradePorts["versionOneProjectionOf"]>()
      .mockReturnValue({ inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() });

    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        command: {
          ...command,
          selectionRepositoryOf: () => ({
            read: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
          }),
        },
        ports: { ...PORTS, versionOneProjectionOf },
        proofOf: vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue({
          outcome: "failed",
          error: {
            kind: "unplaceable-path",
            file: vendor.value,
            unrestored: [],
            removedByVersionOne: [],
          },
        }),
      }),
    );
    const [projectionCall] = versionOneProjectionOf.mock.calls;
    assert.isDefined(projectionCall);
    const [{ projectionFile: handed }] = projectionCall;

    expect(handed).toEqual(projectionFile.value);
  });

  it("records what version 1's own project writes through the ports the upgrade was given, for the proof to put back", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
    const projection = createAbsoluteRoot("/repo/disciplines.eslint.mjs");
    assert(projection.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const versionOneProjectionOf = vi
      .fn<UpgradePorts["versionOneProjectionOf"]>()
      .mockReturnValue({ inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() });
    const proofOf = createRefusedProof(vendor.value);
    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        command: {
          ...command,
          fileText: { read: vi.fn(), exists: () => "absent", write },
          selectionRepositoryOf: () => ({
            read: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
          }),
        },
        ports: { ...PORTS, versionOneProjectionOf },
        proofOf,
      }),
    );
    const platformCall = versionOneProjectionOf.mock.calls[0];
    assert.isDefined(platformCall);
    const [platform] = platformCall;
    const proofRequestCall = proofOf.mock.calls[0];
    assert.isDefined(proofRequestCall);
    const [proofRequest] = proofRequestCall;

    platform.fileText.write({ path: projection.value, text: "projected" });
    const reading = await proofRequest.versionOneProjectionsOf();

    expect(reading).toEqual({
      written: [{ kind: "file-created", path: projection.value }],
      removed: [],
      outcome: {
        outcome: "failed",
        error: { kind: "project-failed", failure: SELECTION_ABSENT },
      },
    });
    expect(write.mock.calls).toEqual([[{ path: projection.value, text: "projected" }]]);
  });

  it("hands the proof a mapping of version 1 projection imports that names version 1's load failure", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
    const unplaced = createRepoPath("a");
    assert(unplaced.outcome === "ok");
    const mapImportsToVersionTwo = vi.fn();
    const proofOf = createRefusedProof(unplaced.value);

    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        command: {
          ...command,
          selectionRepositoryOf: () => ({
            read: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
          }),
        },
        ports: {
          ...PORTS,
          versionOneProjectionOf: vi
            .fn<UpgradePorts["versionOneProjectionOf"]>()
            .mockReturnValue({ inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo }),
        },
        proofOf,
      }),
    );
    const proofRequestCall = proofOf.mock.calls[0];
    assert.isDefined(proofRequestCall);
    const [proofRequest] = proofRequestCall;

    const mapped = await proofRequest.mapVersionOneImports({
      file: projectionFile.value,
      text: "export default [];\n",
    });

    expect(mapped).toEqual({ outcome: "failed", error: SELECTION_ABSENT });
    expect(mapImportsToVersionTwo).not.toHaveBeenCalled();
  });

  it("fails the version 2 run with the found tree's own load failure", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const layout = createTeamLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
    });
    const written = createRepoPath("hone.eslint.d.mts");
    assert(written.outcome === "ok");
    const proofRunsOf = vi.fn<ProofRunsOf>();
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: { ...PORTS, entryKind: { kindOf } },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      proofRunsOf,
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
      foundTreeReach: () => CONFIG_ABSENT_REACH,
    });

    await runUpgrade(input);
    const sourcesCall = proofRunsOf.mock.calls[0];
    assert.isDefined(sourcesCall);
    const [sources] = sourcesCall;

    const run = await sources.versionTwo({ written: [written.value] });

    expect(run).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
  });

  it("hands the version 2 run the upgrade's own report pointers", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const layout = createTeamLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
    });
    const proofRunsOf = vi.fn<ProofRunsOf>();
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: { ...PORTS, entryKind: { kindOf } },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      proofRunsOf,
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
    });

    await runUpgrade(input);

    const sourcesCall = proofRunsOf.mock.calls[0];
    assert.isDefined(sourcesCall);
    const [sources] = sourcesCall;

    expect(sources.pointers).toEqual(input.pointers);
  });

  it("reaches the found tree for the version 2 run with the team layout's and the proof's writes", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const layout = createTeamLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
    });
    const written = createRepoPath("hone.eslint.d.mts");
    assert(written.outcome === "ok");
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: { ...PORTS, entryKind: { kindOf } },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
      foundTreeReach: vi.fn<UpgradeInput["foundTreeReach"]>().mockReturnValue(CONFIG_ABSENT_REACH),
    });

    await runUpgrade(input);
    const sourcesCall = vi.mocked(input.proofRunsOf).mock.calls[0];
    assert.isDefined(sourcesCall);
    const [sources] = sourcesCall;

    await sources.versionTwo({ written: [written.value] });
    const reached = vi.mocked(input.foundTreeReach).mock.calls;

    expect(reached).toEqual(TEAM_PROJECTION_WRITES);
  });

  it("hands the proof the records folder it is given", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);

    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        proofOf,
      }),
    );
    const proofInputCall = proofOf.mock.calls[0];
    assert.isDefined(proofInputCall);
    const [proofInput] = proofInputCall;

    expect(proofOf).toHaveBeenCalledOnce();
    expect(proofInput.recordsFolder).toBe("config/records");
  });

  it("hands the proof the upgrade content of Hone's catalogue and the team catalogues read after writing the team layout", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const hone = createCheckCatalogue("hone");
    const teamClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(teamClause.outcome === "ok");
    const team: UpgradeCatalogue = {
      ...createCheckCatalogue({ name: acme.value }),
      versionOneClauses: createMemberClauseIndex({
        members: [{ clause: teamClause.value, sight: { kind: "sees-no-symptom" }, checks: [] }],
      }),
    };
    const expected = createVersionOneContent({ tool: hone, teams: [team] });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);

    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "ok", value: hone }),
        readTeamCatalogues: () => ({ outcome: "ok", value: [team] }),
        proofOf,
      }),
    );
    const [proofCall] = proofOf.mock.calls;
    assert.isDefined(proofCall);
    const [proofInput] = proofCall;

    expect(proofInput.versionOne).toEqual(expected);
  });

  it("fails the record commands' projection with the found tree's own load failure", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const layout = createTeamLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
    });
    const written = createRepoPath("hone.eslint.d.mts");
    assert(written.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: { ...PORTS, entryKind: { kindOf } },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      proofOf,
      foundTreeReach: () => CONFIG_ABSENT_REACH,
    });

    await runUpgrade(input);
    const proofCall = proofOf.mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;

    const projected = await proof.recordCommands.project({
      written: [written.value],
    });

    expect(projected).toEqual({
      outcome: "failed",
      error: {
        kind: "run-failed",
        failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      },
    });
  });

  it("reaches the found tree for the record commands' projection with the team layout's and the proof's writes", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const names = createRepoPath("acme/version-two-names.json");
    assert(names.outcome === "ok");
    const versionOneFile = createRepoPath("acme/rules/ACME-1/discipline.json");
    assert(versionOneFile.outcome === "ok");
    const layout = createTeamLayout({
      acme: acme.value,
      team: { folder: folder.value, names: names.value, versionOneFile: versionOneFile.value },
    });
    const written = createRepoPath("hone.eslint.d.mts");
    assert(written.outcome === "ok");
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: { ...PORTS, entryKind: { kindOf } },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      proofOf: vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED),
      foundTreeReach: vi.fn<UpgradeInput["foundTreeReach"]>().mockReturnValue(CONFIG_ABSENT_REACH),
    });

    await runUpgrade(input);
    const proofCall = vi.mocked(input.proofOf).mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;

    await proof.recordCommands.project({ written: [written.value] });
    const reached = vi.mocked(input.foundTreeReach).mock.calls;

    expect(reached).toEqual(TEAM_PROJECTION_WRITES);
  });

  it("hands the proof the settings file it was given, apart from the version 1 projection file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      proofOf,
    });

    await runUpgrade(input);
    const proofCall = proofOf.mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;

    expect(proof.settingsFile).toBe(settingsFile.value);
  });

  it("writes the settings edit prune-debt makes to the settings file it was given, apart from the version 1 projection file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      settingsText: { read: () => ({ outcome: "ok", value: "{}" }), write: vi.fn() },
      settingsListEditor: { remove: () => '{ "exclude": [] }' },
      foundTreeReach: () => createUnmatchedExcludeReach(dist.value),
      proofOf,
    });

    await runUpgrade(input);
    const proofCall = proofOf.mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;

    const pruned = await proof.recordCommands.pruneDebt({ written: [] });

    assert(pruned.outcome === "ok");
    expect(pruned.value.changes.write).toEqual([
      { file: "config/hone.config.json", text: '{ "exclude": [] }' },
    ]);
  });

  it("edits the settings text it was given when prune-debt removes an exclude entry", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const remove = vi.fn<SettingsListEditor["remove"]>().mockReturnValue("{}");
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      settingsText: {
        read: () => ({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
        write: vi.fn(),
      },
      settingsListEditor: { remove },
      foundTreeReach: () => createUnmatchedExcludeReach(dist.value),
      proofOf,
    });

    await runUpgrade(input);
    const proofCall = proofOf.mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;

    await proof.recordCommands.pruneDebt({ written: [] });

    expect(remove.mock.calls).toEqual([
      [{ text: '{ "exclude": ["dist"] }', removals: { exclude: ["dist"], fixtures: [] } }],
    ]);
  });

  it("hands the version 1 check the projection file it was given, apart from the settings file", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
    });

    const beforeInput = createUpgradeBeforeInput({
      ...input,
      projectionFileText: command.fileText,
      prepared: {
        check: {
          ...command,
          repoRoot: repoRoot.value,
          installRoot: installRoot.value,
          moduleExtension: ".ts",
          assessment: { forfeiture: "this-run" },
          selectionRepository: { read: vi.fn() },
          exceptionRepository: { read: vi.fn() },
        },
        read: createVersionOneRead({ exclude: vendor.value, settings: versionOneSettings.value }),
        tool: TOOL_CATALOGUE,
        trackedPaths: [],
      },
      versionOne: createVersionOneContent({ tool: TOOL_CATALOGUE, teams: [] }),
    });

    expect(beforeInput.projectionFile).toBe(projectionFile.value);
  });

  it("hands the version 1 check the upgrade content, and its settings sources the record kinds Hone's catalogue in it gives", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const command = commandOver({ git: createListingGit({ tracked: TRACKED }) });
    const settingsSourcesOf = vi.fn<UpgradePorts["settingsSourcesOf"]>();
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      ports: { ...PORTS, settingsSourcesOf },
    });
    const tool: ToolUpgradeCatalogue = {
      catalogue: DEBT_ONLY_CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [] }),
    };
    const versionOne = createVersionOneContent({ tool, teams: [] });

    const beforeInput = createUpgradeBeforeInput({
      ...input,
      projectionFileText: command.fileText,
      prepared: {
        check: {
          ...command,
          repoRoot: repoRoot.value,
          installRoot: installRoot.value,
          moduleExtension: ".ts",
          assessment: { forfeiture: "this-run" },
          selectionRepository: { read: vi.fn() },
          exceptionRepository: { read: vi.fn() },
        },
        read: createVersionOneRead({ exclude: vendor.value, settings: versionOneSettings.value }),
        tool: TOOL_CATALOGUE,
        trackedPaths: [],
      },
      versionOne,
    });

    expect(beforeInput.versionOne).toBe(versionOne);
    expect(settingsSourcesOf).toHaveBeenCalledExactlyOnceWith({
      fileText: input.command.fileText,
      fileRemoval: PORTS.fileRemoval,
      directory: PORTS.directory,
      path: input.command.path,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
    });
  });
});

const createCheckCatalogue = (ruleSet: UpgradeCatalogue["ruleSet"]): UpgradeCatalogue => ({
  ruleSet,
  versionOneClauses: createMemberClauseIndex({ members: [] }),
  catalogue: {
    ...FOUND_TREE_CATALOGUE,
    checks: [
      {
        symptom: { ruleSet, name: "direct-console" },
        name: "console-calls",
        page: "direct-console/console-calls.md",
        forms: [],
        findingSpecifics: [],
        engines: [],
      },
    ],
  },
});

const NAMES_FILE = "acme/version-two-names.json";

const DIRECT_CONSOLE_MISSING = {
  missing: "definition",
  definition: { kind: "symptom", name: "direct-console" },
} satisfies Omit<Extract<TeamNameMissing, { missing: "definition" }>, "namesFile">;

const CONSOLE_NAMING = { naming: "named", title: "Console calls" } as const;

const CONSOLE_TEAM_CLAUSE = {
  summary: "no direct console output",
  anchor: { kind: "file" },
  exceptions: "allowed",
  cases: { flag: [], allow: [] },
  pieces: [],
} satisfies Omit<VersionOneTeamClause, "naming" | "clause">;

const DRAFT_TEAM_CLAUSE = {
  naming: { naming: "unnamed" },
  summary: "no draft output",
  anchor: { kind: "file" },
  exceptions: "allowed",
  cases: { flag: [], allow: [] },
  pieces: [],
} satisfies Omit<VersionOneTeamClause, "clause">;

const NAMES_LAYOUT = {
  definitions: [],
  versionOneFiles: [],
} satisfies Omit<VersionOneTeamLayout, "clauses" | "ruleSet" | "location" | "namesFile">;

const HANDED_SELECTION = {
  version: 1,
  ruleSets: [],
  clauses: createMemberClauseIndex({ members: [] }),
  exclude: ["vendor"],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: createMemberClauseIndex({ members: [] }),
  checkEditions: "pinned",
};

const DEBT_ONLY_CATALOGUE: UpgradeCatalogue["catalogue"] = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
  symptoms: [],
  reviewOnlyChecks: [],
  namedBans: [],
  checks: [],
};

describe("what the upgrade takes from Hone's own catalogue", () => {
  it("hands the team layouts the record kinds Hone's own catalogue gives", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const tool: ToolUpgradeCatalogue = {
      catalogue: DEBT_ONLY_CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [] }),
    };

    const versionOneTeamLayoutsOf = vi
      .fn<UpgradeInput["versionOneTeamLayoutsOf"]>()
      .mockReturnValue({ outcome: "failed", error: SELECTION_ABSENT });

    const upgraded = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "ok", value: tool }),
        versionOneTeamLayoutsOf,
      }),
    );

    expect(versionOneTeamLayoutsOf).toHaveBeenCalledExactlyOnceWith({
      selection: HANDED_SELECTION,
      toolRecordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
    });
    expect(upgraded).toEqual({
      outcome: "failed",
      error: { stopped: "load-failed", failure: SELECTION_ABSENT },
    });
  });

  it("reads the team catalogues after writing with the record kinds Hone's own catalogue gives", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const tool: ToolUpgradeCatalogue = {
      catalogue: DEBT_ONLY_CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [] }),
    };
    const readTeamCatalogues = vi
      .fn<UpgradeInput["readTeamCatalogues"]>()
      .mockReturnValue({ outcome: "ok", value: [] });

    await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "ok", value: tool }),
        readTeamCatalogues,
        proofOf: vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED),
      }),
    );

    expect(readTeamCatalogues).toHaveBeenCalledExactlyOnceWith({
      selection: HANDED_SELECTION,
      toolRecordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
    });
  });

  it("refuses a team check named as one of Hone's own checks", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const namesFile = createRepoPath(NAMES_FILE);
    assert(namesFile.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const missing: readonly TeamNameMissing[] = [
      {
        missing: "own-check-name",
        clause: consoleClause.value,
        check: consoleCheck,
        namesFile: namesFile.value,
      },
      { missing: "clause", clause: draftClause.value, namesFile: namesFile.value },
      { ...DIRECT_CONSOLE_MISSING, namesFile: namesFile.value },
    ];
    const layout: VersionOneTeamLayout = {
      ...NAMES_LAYOUT,
      location: { location: "folder", path: folder.value },
      namesFile: namesFile.value,
      ruleSet: { name: acme.value },
      clauses: [
        {
          ...CONSOLE_TEAM_CLAUSE,
          clause: consoleClause.value,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
        },
        { ...DRAFT_TEAM_CLAUSE, clause: draftClause.value },
      ],
    };

    const upgraded = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "ok", value: createCheckCatalogue("hone") }),
        versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      }),
    );

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "plan-refused",
          refusal: { kind: "team-names-missing", missing },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
  });

  it("doesn't refuse a team check as one of Hone's when Hone's catalogue holds no check of that name", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-1#draft-calls");
    assert(draftClause.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const folder = createRepoPath("acme");
    assert(folder.outcome === "ok");
    const namesFile = createRepoPath(NAMES_FILE);
    assert(namesFile.outcome === "ok");
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const missing: readonly TeamNameMissing[] = [
      { missing: "clause", clause: draftClause.value, namesFile: namesFile.value },
      { ...DIRECT_CONSOLE_MISSING, namesFile: namesFile.value },
    ];
    const layout: VersionOneTeamLayout = {
      ...NAMES_LAYOUT,
      location: { location: "folder", path: folder.value },
      namesFile: namesFile.value,
      ruleSet: { name: acme.value },
      clauses: [
        {
          ...CONSOLE_TEAM_CLAUSE,
          clause: consoleClause.value,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
        },
        { ...DRAFT_TEAM_CLAUSE, clause: draftClause.value },
      ],
    };

    const upgraded = await runUpgrade(
      createUpgradeInput({
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        paths: {
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
          projectionFile: projectionFile.value,
          vendor: vendor.value,
          versionOneSettings: versionOneSettings.value,
        },
        readToolCatalogue: () => ({ outcome: "ok", value: TOOL_CATALOGUE }),
        versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [layout] }),
      }),
    );

    expect(upgraded).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "plan-refused",
          refusal: { kind: "team-names-missing", missing },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
  });
});

describe("the debt the record commands record", () => {
  const LOOP_ADDRESS = "loop-keyword#for-statements";

  const LOOP_KEYWORD: Symptom = {
    ruleSet: TOOL_RULE_SET,
    name: "loop-keyword",
    title: "Loop keyword",
    seen: "`for` or `while`.",
    mayIndicate: [],
    breachUsuallySits: "in the unit",
    recipes: [],
    correctUses: [],
  };

  const LOOP_CHECK: Check = {
    name: "for-statements",
    symptom: LOOP_KEYWORD,
    page: "loop-keyword/for-statements.md",
    engines: [{ name: "walker" }],
    forms: [],
    findingSpecifics: [],
  };

  const LOOP_FOUND_TREE_CATALOGUE: SymptomCatalogue = {
    ...FOUND_TREE_CATALOGUE,
    symptoms: [LOOP_KEYWORD],
    checks: [LOOP_CHECK],
  };

  const LOOP_FOUND_TREE_CONTENT = createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: LOOP_FOUND_TREE_CATALOGUE }],
  });

  const createLoopSettings = (edition: Edition): NamedSettingsReading => ({
    ...FOUND_TREE_SETTINGS,
    content: LOOP_FOUND_TREE_CONTENT,
    selection: {
      ...FOUND_TREE_SETTINGS.selection,
      selected: [
        {
          address: { ruleSet: TOOL_RULE_SET, check: LOOP_ADDRESS },
          exceptions: "allowed",
          binding: {
            address: LOOP_ADDRESS,
            ruleSet: TOOL_RULE_SET,
            engine: "walker",
            pieceRoot: "/install/loop",
            settings: {},
            settingValues: {},
            anchor: { kind: "file" },
            edition,
          },
          editions: { declared: [edition], default: edition, latest: edition },
        },
      ],
    },
  });

  const createLoopRun = (loopFile: RepoPath): NamedEngineRun => ({
    mechanism: "walker",
    hits: [
      {
        check: LOOP_ADDRESS,
        file: loopFile,
        ruleSet: TOOL_RULE_SET,
        anchor: { line: 1, column: 0 },
        snippet: "for",
      },
    ],
    nativeExceptions: [],
    coverableKinds: [],
    projection: "none",
    coverage: { kind: "scoped", candidateFiles: [loopFile], inapplicable: [] },
    comparedOutputs: [],
    slices: [],
    measured: [{ check: LOOP_ADDRESS, file: loopFile, ruleSet: TOOL_RULE_SET }],
    unprojectedFolders: [],
    misnamedRuleIds: [],
  });

  const createLoopReach = (request: {
    readonly edition: Edition;
    readonly loopFile: RepoPath;
  }): FoundTreeReach => ({
    stages: {
      ...EMPTY_TREE_REACH.stages,
      catalogue: () => ({
        outcome: "ok",
        value: LOOP_FOUND_TREE_CATALOGUE,
      }),
      settings: () => ({ outcome: "ok", value: createLoopSettings(request.edition) }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [request.loopFile], unchecked: [], declaredConfigRoots: [] },
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          nestedRepositories: [],
          fixtureFiles: [],
        },
      }),
      engines: () => Promise.resolve({ outcome: "ok", value: [createLoopRun(request.loopFile)] }),
    },
    recordsSourceFor: EMPTY_TREE_REACH.recordsSourceFor,
  });

  it("records debt through the record commands in the records folder it is given", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const versionOneSettings = createRepoPath("disciplines.json");
    assert(versionOneSettings.outcome === "ok");
    const loopFile = createRepoPath("src/loop.ts");
    assert(loopFile.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const documentsWithAdded = vi
      .fn<UpgradePorts["recordsEditor"]["documentsWithAdded"]>()
      .mockReturnValue({ outcome: "ok", value: [] });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      paths: {
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
        projectionFile: projectionFile.value,
        vendor: vendor.value,
        versionOneSettings: versionOneSettings.value,
      },
      ports: {
        ...PORTS,
        recordsEditor: {
          ...PORTS.recordsEditor,
          documentsWithAdded,
          documentsWithRepointed: () => ({ outcome: "ok", value: [] }),
          mapRecountsToDocuments: () => ({ outcome: "ok", value: [] }),
        },
      },
      foundTreeReach: () => createLoopReach({ edition: edition.value, loopFile: loopFile.value }),
      proofOf,
    });

    await runUpgrade(input);
    const proofCall = proofOf.mock.calls[0];
    assert.isDefined(proofCall);
    const [proof] = proofCall;
    await proof.recordCommands.recordDebt({ written: [] });

    expect(documentsWithAdded).toHaveBeenCalledExactlyOnceWith({
      documents: [],
      additions: [
        {
          file: "config/records/debt/loop-keyword.json",
          entry: { answers: "loop-keyword#for-statements", file: "src/loop.ts", findings: 1 },
        },
      ],
    });
  });
});
