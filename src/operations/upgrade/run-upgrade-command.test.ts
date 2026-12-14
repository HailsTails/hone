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
  VersionOneReadOf,
} from "../../application/ports/records/version-one-reading.ts";
import type { RunSettingsOf } from "../../application/ports/selection/selection-repository.ts";
import type { ExcludeEntriesEditor } from "../../application/ports/settings/exclude-entries-editor.ts";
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
import type {
  Check,
  RecordKind,
  Symptom,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../domain/rule-set/identifier-types.ts";
import type { RuleSetCatalogue } from "../../domain/settings/check-choices.ts";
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
const ROOTS = [REPO_ROOT, INSTALL_ROOT] as const;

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
  settingsFormat: { fileOf: vi.fn(), documentOf: vi.fn(), textOf: vi.fn() },
  settingsSourcesOf: vi.fn(),
  checkPieceSourceOf: vi.fn(),
  namedEngine: { load: vi.fn() },
  versionOneProjectionOf: vi.fn(),
  directory: { list: vi.fn(), create: vi.fn() },
  fileCreation: { createNew: vi.fn() },
  fileRemoval: { remove: vi.fn() },
  directoryRemoval: { removeEmpty: vi.fn() },
  entryKind: { kindOf: vi.fn() },
  loadFailureDetail: vi.fn(),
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

const VERSION_ONE_READ_EXCLUDING_VENDOR: ReturnType<VersionOneReadOf> = {
  outcome: "ok",
  value: {
    reading: {
      selection: {
        version: 1,
        ruleSets: [],
        clauses: [],
        exclude: [repoPathOf("vendor")],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings: [],
        checkEditions: "pinned",
      },
      heads: [],
    },
    versionOneFiles: {
      recordsFiles: [],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
      settings: repoPathOf("disciplines.json"),
    },
  },
};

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
  clauses: [],
  namedBans: [],
  checks: [],
};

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
  notes: [],
};

const UNMATCHED_EXCLUDE_REACH = {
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
        unmatchedExcludes: [repoPathOf("dist")],
        nestedRepositories: [],
      },
    }),
    engines: () => Promise.resolve({ outcome: "ok", value: [] }),
    projections: vi.fn(),
    renamed: () => ({ measured: "yes", renamed: new Map() }),
    touched: () => ({ measured: "yes", paths: new Set() }),
  },
  recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: [] }), readAt: vi.fn() }),
} satisfies FoundTreeReach;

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

const NO_RECORDS = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
} as const;

const createLoopSettings = (edition: Edition): NamedSettingsReading => ({
  ...FOUND_TREE_SETTINGS,
  selection: {
    ...FOUND_TREE_SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: LOOP_ADDRESS },
        check: LOOP_CHECK,
        exceptions: "allowed",
        binding: {
          address: LOOP_ADDRESS,
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          pieceRoot: "/install/loop",
          settings: {},
          checkSettings: {},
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
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createLoopReach = (request: {
  readonly edition: Edition;
  readonly loopFile: RepoPath;
}): FoundTreeReach => ({
  stages: {
    ...UNMATCHED_EXCLUDE_REACH.stages,
    catalogue: () => ({
      outcome: "ok",
      value: { ...FOUND_TREE_CATALOGUE, symptoms: [LOOP_KEYWORD], checks: [LOOP_CHECK] },
    }),
    settings: () => ({ outcome: "ok", value: createLoopSettings(request.edition) }),
    tree: () => ({
      outcome: "ok",
      value: {
        tree: { tracked: [request.loopFile], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        nestedRepositories: [],
      },
    }),
    engines: () => Promise.resolve({ outcome: "ok", value: [createLoopRun(request.loopFile)] }),
  },
  recordsSourceFor: UNMATCHED_EXCLUDE_REACH.recordsSourceFor,
});

const createUpgradeInput = ({
  repoRoot,
  installRoot,
  ...request
}: Partial<UpgradeInput> & {
  readonly git: GitPort;
  readonly path?: Partial<PathPort> | undefined;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): UpgradeInput => ({
  command: commandOver({ git: request.git, path: request.path }),
  ports: PORTS,
  measureVersionOne: vi.fn<UpgradeInput["measureVersionOne"]>(),
  located: { repoRoot, installRoot },
  recordsFolder: repoPathOf("hone-records"),
  runSettingsOf: vi.fn<RunSettingsOf>().mockReturnValue(SETTINGS_READ),
  settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
  excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
  catalogues: () => ({ outcome: "ok", value: [] }),
  externalCataloguesOf: () => ({ outcome: "ok", value: [] }),
  versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [] }),
  createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>(),
  importsRewriterOf: vi
    .fn<UpgradeInput["importsRewriterOf"]>()
    .mockResolvedValue({ outcome: "ok", value: vi.fn<ImportsRewrittenOf>() }),
  recordsOnDiskOf: () => RECORDS_ON_DISK,
  versionOneReadOf: () => VERSION_ONE_READ_EXCLUDING_VENDOR,
  proofRunsOf: vi.fn(),
  proofOf: vi.fn(),
  foundTreeReach: vi.fn(),
  pointers: {
    showPage: ({ target }) => target,
    pruneCommand: "hone prune-debt --repo /repo",
    projectCommand: "hone project --repo /repo",
  },
  settingsFile: repoPathOf("hone.config.json"),
  versionOneProjectionFile: repoPathOf("disciplines.eslint.mjs"),
  ...request,
});

const createTeamLayout = (acme: RuleSetName): VersionOneTeamLayout => ({
  ruleSet: { name: acme },
  location: { location: "folder", path: repoPathOf("acme") },
  namesFile: repoPathOf("acme/version-two-names.json"),
  clauses: [],
  definitions: [
    { kind: "principle", name: "repository-ready", title: "Ready", facts: {}, refers: [] },
  ],
  versionOneFiles: [repoPathOf("acme/rules/ACME-1/discipline.json")],
});

const createUnpiecedLayout = (request: {
  readonly acme: RuleSetName;
  readonly console: ClauseAddress;
}): VersionOneTeamLayout => ({
  ...createTeamLayout(request.acme),
  clauses: [
    {
      clause: request.console,
      naming: { naming: "unnamed" },
      summary: "no direct console output",
      anchor: { kind: "file" },
      exceptions: "allowed",
      cases: { flag: [], allow: [] },
      pieces: [],
    },
  ],
});

const createPiecedLayout = (request: {
  readonly acme: RuleSetName;
  readonly console: ClauseAddress;
  readonly edition: Edition;
}): VersionOneTeamLayout => ({
  ...createUnpiecedLayout(request),
  clauses: [
    {
      clause: request.console,
      naming: { naming: "unnamed" },
      summary: "no direct console output",
      anchor: { kind: "file" },
      exceptions: "allowed",
      cases: { flag: [], allow: [] },
      pieces: [
        {
          mechanism: "walker",
          settings: { module: "console.ts" },
          checkSettings: {},
          editions: {
            declared: [request.edition],
            default: request.edition,
            latest: request.edition,
          },
          folder: repoPathOf("acme/mechanisms/audit/ACME-1"),
          module: repoPathOf("console.ts"),
          files: [{ file: repoPathOf("console.ts"), text: "export const check = {};\n" }],
        },
      ],
    },
  ],
});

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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const git = createListingGit({ tracked: TRACKED });

    const upgrade = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const git = createListingGit({
      tracked: {
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a git repository" },
      },
    });

    const upgrade = await runUpgrade(createUpgradeInput({ repoRoot, installRoot, git }));

    expect(upgrade).toEqual({
      outcome: "failed",
      error: {
        stopped: "load-failed",
        failure: { kind: "git-failed", detail: "git ls-files: not a git repository" },
      },
    });
  });

  it("stops on the shipped catalogues' load failure and reads no records", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const recordsOnDiskOf = vi.fn<RecordsOnDiskOf>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
        catalogues: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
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
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const consoleClause = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleClause.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const piecedLayout = createPiecedLayout({
      acme: acme.value,
      console: consoleClause.value,
      edition: firstEdition.value,
    });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofOf = vi.fn<UpgradeInput["proofOf"]>();
    const importsRewriterOf = vi.fn<UpgradeInput["importsRewriterOf"]>();

    const upgrade = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
        versionOneTeamLayoutsOf: () => ({
          outcome: "ok",
          value: [createUnpiecedLayout({ acme: acme.value, console: consoleClause.value })],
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
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const git = createListingGit({
        tracked: {
          outcome: "ok",
          value: [repoPathOf("package.json"), repoPathOf("vendor/x.md")],
        },
      });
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
          repoRoot,
          installRoot,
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
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const git = createListingGit({
        tracked: { outcome: "ok", value: [repoPathOf("package.json")] },
      });
      const read = vi.fn<FileTextPort["read"]>();
      const proofOf = vi.fn().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: repoPathOf("package.json"),
          unrestored: [],
          removedByVersionOne: [],
        },
      });
      const command = commandOver({ git });

      const upgrade = await runUpgrade(
        createUpgradeInput({
          repoRoot,
          installRoot,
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
    const EFFECT_ROOTS = [
      REPO_ROOT,
      INSTALL_ROOT,
      "/repo/hone-records",
      "/repo/hone.config.json",
    ] as const;

    const OK = { outcome: "ok", value: undefined } as const;

    const ORACLE_FAILED = {
      outcome: "failed",
      error: {
        kind: "oracle-failed",
        failure: { kind: "version-one-run-failed", detail: "x" },
        unrestored: [],
        removedByVersionOne: [],
      },
    } as const;

    it("applies each kind of effect through the ports the upgrade was given", async () => {
      const roots = everyOk({ entries: EFFECT_ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot, folder, file] = roots.value;
      const git = createListingGit({ tracked: TRACKED });
      const command = commandOver({ git });
      const write = vi.fn<FileTextPort["write"]>().mockReturnValue(OK);
      const create = vi.fn<DirectoryPort["create"]>().mockReturnValue(OK);
      const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] });
      const createNew = vi.fn<FileCreationPort["createNew"]>().mockReturnValue(OK);
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK);
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(OK);
      const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(ORACLE_FAILED);

      await runUpgrade(
        createUpgradeInput({
          repoRoot,
          installRoot,
          git,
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
      const [[proofRequest]] = proofOf.mock.calls;
      proofRequest.effects.apply({
        effects: [
          { kind: "create-directory", path: folder },
          { kind: "create-file", path: file, text: "settings" },
          { kind: "replace-file", path: file, text: "new", original: "old" },
          { kind: "remove-file", path: file },
          { kind: "remove-directory-if-empty", path: folder },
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
        [[{ path: folder }]],
        [[{ path: file, text: "settings" }]],
        [[{ path: file, text: "new" }]],
        [[{ path: file }]],
        [[{ path: folder }]],
        [[{ path: folder }]],
      ]);
    });

    it("undoes each kind of write through the ports the upgrade was given", async () => {
      const roots = everyOk({ entries: EFFECT_ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot, folder, file] = roots.value;
      const git = createListingGit({ tracked: TRACKED });
      const command = commandOver({ git });
      const write = vi.fn<FileTextPort["write"]>().mockReturnValue(OK);
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK);
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(OK);
      const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(ORACLE_FAILED);

      await runUpgrade(
        createUpgradeInput({
          repoRoot,
          installRoot,
          git,
          command: { ...command, fileText: { ...command.fileText, write } },
          ports: { ...PORTS, fileRemoval: { remove }, directoryRemoval: { removeEmpty } },
          proofOf,
        }),
      );
      const [[proofRequest]] = proofOf.mock.calls;

      const undo = proofRequest.effects.undo({
        writes: [
          { kind: "file-replaced", path: file, original: "old" },
          { kind: "file-created", path: file },
          { kind: "directory-created", path: folder },
        ],
      });

      expect(undo).toEqual([]);
      expect([write.mock.calls, remove.mock.calls, removeEmpty.mock.calls]).toEqual([
        [[{ path: file, text: "old" }]],
        [[{ path: file }]],
        [[{ path: folder }]],
      ]);
    });
  });

  it("records what version 1's own project writes through the ports the upgrade was given, for the proof to put back", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const git = createListingGit({ tracked: TRACKED });
    const command = commandOver({ git });
    const projection = createAbsoluteRoot("/repo/disciplines.eslint.mjs");
    assert(projection.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const versionOneProjectionOf = vi
      .fn<UpgradePorts["versionOneProjectionOf"]>()
      .mockReturnValue({ inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "unplaceable-path",
        file: repoPathOf("a"),
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git,
        command: {
          ...command,
          fileText: { read: vi.fn(), exists: () => "absent", write },
          selectionRepositoryOf: () => ({
            read: () => ({ outcome: "failed", error: SELECTION_ABSENT }),
          }),
        },
        ports: { ...PORTS, versionOneProjectionOf, loadFailureDetail: () => "selection is absent" },
        recordsOnDiskOf: vi.fn<RecordsOnDiskOf>().mockReturnValue(RECORDS_ON_DISK),
        versionOneReadOf: vi
          .fn<VersionOneReadOf>()
          .mockReturnValue(VERSION_ONE_READ_EXCLUDING_VENDOR),
        proofOf,
      }),
    );
    const [[platform]] = versionOneProjectionOf.mock.calls;
    const [[proofRequest]] = proofOf.mock.calls;

    platform.fileText.write({ path: projection.value, text: "projected" });
    const reading = await proofRequest.versionOneProjectionsOf();

    expect(reading).toEqual({
      written: [{ kind: "file-created", path: projection.value }],
      removed: [],
      outcome: {
        outcome: "failed",
        error: { kind: "project-failed", detail: "selection is absent" },
      },
    });
    expect(write.mock.calls).toEqual([[{ path: projection.value, text: "projected" }]]);
  });

  it("hands the proof a mapping of version 1 projection imports that names version 1's load failure", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const git = createListingGit({ tracked: TRACKED });
    const command = commandOver({ git });
    const mapImportsToVersionTwo = vi.fn();
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "unplaceable-path",
        file: repoPathOf("a"),
        unrestored: [],
        removedByVersionOne: [],
      },
    });

    await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git,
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
          loadFailureDetail: () => "selection is absent",
        },
        recordsOnDiskOf: vi.fn<RecordsOnDiskOf>().mockReturnValue(RECORDS_ON_DISK),
        versionOneReadOf: vi
          .fn<VersionOneReadOf>()
          .mockReturnValue(VERSION_ONE_READ_EXCLUDING_VENDOR),
        proofOf,
      }),
    );
    const [[proofRequest]] = proofOf.mock.calls;

    const mapped = await proofRequest.mapVersionOneImports({
      file: repoPathOf("disciplines.eslint.mjs"),
      text: "export default [];\n",
    });

    expect(mapped).toEqual({ outcome: "failed", error: { detail: "selection is absent" } });
    expect(mapImportsToVersionTwo).not.toHaveBeenCalled();
  });

  it("fails the version 2 run with the found tree's own load failure", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofRunsOf = vi.fn<ProofRunsOf>();
    const foundTreeReach = vi
      .fn<UpgradeInput["foundTreeReach"]>()
      .mockReturnValue(CONFIG_ABSENT_REACH);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: {
        ...PORTS,
        entryKind: { kindOf },
        fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
      },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [createTeamLayout(acme.value)] }),
      proofRunsOf,
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
      foundTreeReach,
    });

    await runUpgrade(input);
    const [[sources]] = proofRunsOf.mock.calls;

    const run = await sources.versionTwo({ written: [repoPathOf("hone.eslint.d.mts")] });

    expect(run).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
  });

  it("hands the version 2 run the upgrade's own report pointers", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofRunsOf = vi.fn<ProofRunsOf>();
    const foundTreeReach = vi.fn<UpgradeInput["foundTreeReach"]>();
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: {
        ...PORTS,
        entryKind: { kindOf },
        fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
      },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [createTeamLayout(acme.value)] }),
      proofRunsOf,
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
      foundTreeReach,
    });

    await runUpgrade(input);

    const [[sources]] = proofRunsOf.mock.calls;

    expect(sources.pointers).toEqual(input.pointers);
  });

  it("reaches the found tree for the version 2 run with the team layout's and the proof's writes", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofRunsOf = vi.fn<ProofRunsOf>();
    const foundTreeReach = vi
      .fn<UpgradeInput["foundTreeReach"]>()
      .mockReturnValue(CONFIG_ABSENT_REACH);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: {
        ...PORTS,
        entryKind: { kindOf },
        fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
      },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [createTeamLayout(acme.value)] }),
      proofRunsOf,
      proofOf: async () => ({ outcome: "ok", value: EMPTY_PROOF }),
      foundTreeReach,
    });

    await runUpgrade(input);
    const [[sources]] = proofRunsOf.mock.calls;

    await sources.versionTwo({ written: [repoPathOf("hone.eslint.d.mts")] });

    expect(foundTreeReach.mock.calls).toEqual([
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
    ]);
  });

  it("hands the proof the records folder it is given", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);

    await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
        proofOf,
        recordsFolder: recordsFolder.value,
      }),
    );

    expect(proofOf).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ recordsFolder: "config/records" }),
    );
  });

  it("records debt through the record commands in the records folder it is given", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({
      entries: ["config/records", "src/loop.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, loopFile] = paths.value;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const documentsWithAdded = vi
      .fn<UpgradePorts["recordsEditor"]["documentsWithAdded"]>()
      .mockReturnValue({ outcome: "ok", value: [] });
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      ports: {
        ...PORTS,
        recordsReader: { recordsReadingOf: () => ({ outcome: "ok", value: NO_RECORDS }) },
        recordsEditor: {
          ...PORTS.recordsEditor,
          documentsWithAdded,
          documentsWithRepointed: () => ({ outcome: "ok", value: [] }),
          mapRecountsToDocuments: () => ({ outcome: "ok", value: [] }),
        },
      },
      foundTreeReach: () => createLoopReach({ edition: edition.value, loopFile }),
      recordsFolder,
      proofOf,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    await proof.recordCommands.recordDebt({ written: [] });

    expect(documentsWithAdded.mock.calls).toMatchObject([
      [{ additions: [{ file: "config/records/debt/loop-keyword.json" }] }],
    ]);
  });

  it("fails the record commands' projection with the found tree's own load failure", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const foundTreeReach = vi
      .fn<UpgradeInput["foundTreeReach"]>()
      .mockReturnValue(CONFIG_ABSENT_REACH);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: {
        ...PORTS,
        entryKind: { kindOf },
        fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
      },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [createTeamLayout(acme.value)] }),
      proofOf,
      foundTreeReach,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    const projected = await proof.recordCommands.project({
      written: [repoPathOf("hone.eslint.d.mts")],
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const foundTreeReach = vi
      .fn<UpgradeInput["foundTreeReach"]>()
      .mockReturnValue(CONFIG_ABSENT_REACH);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory");
    kindOf
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent");
    const join = vi.fn<PathPort["join"]>();
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.md");
    join.mockReturnValueOnce("/repo/acme/rules/principles/repository-ready.json");
    join.mockReturnValueOnce("/repo/acme/rules/version-one-names.json");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      path: { join, directoryOf: () => "/repo/acme/rules" },
      ports: {
        ...PORTS,
        entryKind: { kindOf },
        fileCreation: { createNew: () => ({ outcome: "ok", value: undefined }) },
      },
      createItemFileTexts: vi.fn<UpgradeInput["createItemFileTexts"]>().mockReturnValue([
        { extension: ".md", text: "# Ready\n" },
        { extension: ".json", text: "{}\n" },
      ]),
      versionOneTeamLayoutsOf: () => ({ outcome: "ok", value: [createTeamLayout(acme.value)] }),
      proofOf,
      foundTreeReach,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    await proof.recordCommands.project({ written: [repoPathOf("hone.eslint.d.mts")] });

    expect(foundTreeReach.mock.calls).toEqual([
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
    ]);
  });

  it("hands the proof the settings file it was given, apart from the version 1 projection file", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      settingsFile: settingsFile.value,
      versionOneProjectionFile: projectionFile.value,
      proofOf,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    expect(proof.settingsFile).toBe(settingsFile.value);
  });

  it("writes the settings edit prune-debt makes to the settings file it was given, apart from the version 1 projection file", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      settingsFile: settingsFile.value,
      settingsText: { read: () => ({ outcome: "ok", value: "{}" }), write: vi.fn() },
      excludeEntriesEditor: { remove: () => '{ "exclude": [] }' },
      foundTreeReach: () => UNMATCHED_EXCLUDE_REACH,
      proofOf,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    const pruned = await proof.recordCommands.pruneDebt({ written: [] });

    assert(pruned.outcome === "ok");
    expect(pruned.value.changes.write).toEqual([
      { file: "config/hone.config.json", text: '{ "exclude": [] }' },
    ]);
  });

  it("edits the settings text it was given when prune-debt removes an exclude entry", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const proofOf = vi.fn<UpgradeInput["proofOf"]>().mockResolvedValue(PROOF_CARRIED);
    const remove = vi.fn<ExcludeEntriesEditor["remove"]>().mockReturnValue("{}");
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git: createListingGit({ tracked: TRACKED }),
      settingsText: {
        read: () => ({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
        write: vi.fn(),
      },
      excludeEntriesEditor: { remove },
      foundTreeReach: () => UNMATCHED_EXCLUDE_REACH,
      proofOf,
    });

    await runUpgrade(input);
    const [[proof]] = proofOf.mock.calls;

    await proof.recordCommands.pruneDebt({ written: [] });

    expect(remove.mock.calls).toEqual([
      [{ text: '{ "exclude": ["dist"] }', entries: [repoPathOf("dist")] }],
    ]);
  });

  it("hands the version 1 check the projection file it was given, apart from the settings file", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    assert(VERSION_ONE_READ_EXCLUDING_VENDOR.outcome === "ok");
    const git = createListingGit({ tracked: TRACKED });
    const command = commandOver({ git });
    const input = createUpgradeInput({
      repoRoot,
      installRoot,
      git,
      settingsFile: settingsFile.value,
      versionOneProjectionFile: projectionFile.value,
    });

    const beforeInput = createUpgradeBeforeInput({
      ...input,
      projectionFileText: command.fileText,
      prepared: {
        check: {
          ...command,
          repoRoot,
          installRoot,
          moduleExtension: ".ts",
          assessment: { forfeiture: "this-run" },
          selectionRepository: { read: vi.fn() },
          exceptionRepository: { read: vi.fn() },
        },
        read: VERSION_ONE_READ_EXCLUDING_VENDOR.value,
        catalogues: [],
        trackedPaths: [],
      },
    });

    expect(beforeInput.projectionFile).toBe(projectionFile.value);
  });
});

const HONE_CHECK_CATALOGUE: RuleSetCatalogue = {
  ruleSet: "hone",
  catalogue: {
    principles: [],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [],
    symptoms: [],
    clauses: [],
    namedBans: [],
    checks: [
      {
        symptom: { ruleSet: "hone", name: "direct-console" },
        name: "console-calls",
        page: "direct-console/console-calls.md",
        forms: [],
        findingSpecifics: [],
        engines: [],
      },
    ],
  },
};

const createTeamCheckCatalogue = (acme: RuleSetName): RuleSetCatalogue => ({
  ruleSet: { name: acme },
  catalogue: {
    principles: [],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [],
    symptoms: [],
    clauses: [],
    namedBans: [],
    checks: [
      {
        symptom: { ruleSet: { name: acme }, name: "direct-console" },
        name: "console-calls",
        page: "direct-console/console-calls.md",
        forms: [],
        findingSpecifics: [],
        engines: [],
      },
    ],
  },
});

const NAMES_CLAUSES = ["acme/ACME-1#console-calls", "acme/ACME-1#draft-calls"] as const;

const NAMES_FILE = repoPathOf("acme/version-two-names.json");

const DIRECT_CONSOLE_MISSING: TeamNameMissing = {
  missing: "definition",
  definition: { kind: "symptom", name: "direct-console" },
  namesFile: NAMES_FILE,
};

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
  location: { location: "folder", path: repoPathOf("acme") },
  namesFile: repoPathOf("acme/version-two-names.json"),
  definitions: [],
  versionOneFiles: [],
} satisfies Omit<VersionOneTeamLayout, "clauses" | "ruleSet">;

const HANDED_SELECTION = {
  version: 1,
  ruleSets: [],
  clauses: [],
  exclude: ["vendor"],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
};

const DEBT_ONLY_CATALOGUE: RuleSetCatalogue["catalogue"] = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
  symptoms: [],
  clauses: [],
  namedBans: [],
  checks: [],
};

const SELECTION_ABSENT_STOP = {
  outcome: "failed",
  error: { stopped: "load-failed", failure: SELECTION_ABSENT },
};

const runUpgradeOverCatalogue = async (request: {
  readonly catalogue: RuleSetCatalogue;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) => {
  const versionOneTeamLayoutsOf = vi
    .fn<UpgradeInput["versionOneTeamLayoutsOf"]>()
    .mockReturnValue({ outcome: "failed", error: SELECTION_ABSENT });
  const upgraded = await runUpgrade(
    createUpgradeInput({
      repoRoot: request.repoRoot,
      installRoot: request.installRoot,
      git: createListingGit({ tracked: TRACKED }),
      catalogues: () => ({ outcome: "ok", value: [request.catalogue] }),
      versionOneTeamLayoutsOf,
    }),
  );
  return { upgraded, versionOneTeamLayoutsOf };
};

describe("what the upgrade takes from Hone's own catalogue", () => {
  it("hands the team layouts the record kinds Hone's own catalogue gives", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const catalogue: RuleSetCatalogue = { ruleSet: "hone", catalogue: DEBT_ONLY_CATALOGUE };

    const ran = await runUpgradeOverCatalogue({ catalogue, repoRoot, installRoot });

    expect(ran.versionOneTeamLayoutsOf).toHaveBeenCalledExactlyOnceWith({
      selection: HANDED_SELECTION,
      toolRecordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
    });
    expect(ran.upgraded).toEqual(SELECTION_ABSENT_STOP);
  });

  it("hands the team layouts no record kinds from a team's own catalogue", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const catalogue: RuleSetCatalogue = {
      ruleSet: { name: acme.value },
      catalogue: DEBT_ONLY_CATALOGUE,
    };

    const ran = await runUpgradeOverCatalogue({ catalogue, repoRoot, installRoot });

    expect(ran.versionOneTeamLayoutsOf).toHaveBeenCalledExactlyOnceWith({
      selection: HANDED_SELECTION,
      toolRecordKinds: [],
    });
    expect(ran.upgraded).toEqual(SELECTION_ABSENT_STOP);
  });

  it("refuses a team check named as one of Hone's own checks", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const clauses = everyOk({ entries: NAMES_CLAUSES, resolve: createClauseAddress });
    assert(clauses.outcome === "ok");
    const [consoleClause, draftClause] = clauses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const missing: readonly TeamNameMissing[] = [
      {
        missing: "own-check-name",
        clause: consoleClause,
        check: consoleCheck,
        namesFile: NAMES_FILE,
      },
      {
        missing: "clause",
        clause: draftClause,
        namesFile: NAMES_FILE,
      },
      DIRECT_CONSOLE_MISSING,
    ];
    const layout: VersionOneTeamLayout = {
      ...NAMES_LAYOUT,
      ruleSet: { name: acme.value },
      clauses: [
        {
          ...CONSOLE_TEAM_CLAUSE,
          clause: consoleClause,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
        },
        { ...DRAFT_TEAM_CLAUSE, clause: draftClause },
      ],
    };

    const upgraded = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
        catalogues: () => ({ outcome: "ok", value: [HONE_CHECK_CATALOGUE] }),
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

  it("does not count a team check its own catalogue names among Hone's checks", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const clauses = everyOk({ entries: NAMES_CLAUSES, resolve: createClauseAddress });
    assert(clauses.outcome === "ok");
    const [consoleClause, draftClause] = clauses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const directConsole = createCatalogueName("direct-console");
    assert(directConsole.outcome === "ok");
    const consoleCalls = createCatalogueName("console-calls");
    assert(consoleCalls.outcome === "ok");
    const consoleCheck = { symptom: directConsole.value, check: consoleCalls.value };
    const missing: readonly TeamNameMissing[] = [
      {
        missing: "clause",
        clause: draftClause,
        namesFile: NAMES_FILE,
      },
      DIRECT_CONSOLE_MISSING,
    ];
    const layout: VersionOneTeamLayout = {
      ...NAMES_LAYOUT,
      ruleSet: { name: acme.value },
      clauses: [
        {
          ...CONSOLE_TEAM_CLAUSE,
          clause: consoleClause,
          naming: { ...CONSOLE_NAMING, check: consoleCheck },
        },
        { ...DRAFT_TEAM_CLAUSE, clause: draftClause },
      ],
    };

    const upgraded = await runUpgrade(
      createUpgradeInput({
        repoRoot,
        installRoot,
        git: createListingGit({ tracked: TRACKED }),
        catalogues: () => ({ outcome: "ok", value: [createTeamCheckCatalogue(acme.value)] }),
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
