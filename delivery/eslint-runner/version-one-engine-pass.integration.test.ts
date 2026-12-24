import { afterAll, assert, describe, expect, it, vi } from "vitest";

import type { GitPort } from "../../src/application/ports/git-port.ts";
import type { ExceptionRepository } from "../../src/application/ports/records/exception-repository.ts";
import type { FileCarveOutRecord } from "../../src/application/ports/upgrade/record-answer-oracle.ts";
import { createAnsweringOracle } from "../../src/application/upgrade/record-answers/answering-oracle.ts";
import { createUpgradeBefore } from "../../src/application/upgrade/record-answers/upgrade-before.ts";
import type { VersionOneCheckInput } from "../../src/application/upgrade/record-answers/version-one-check-input.ts";
import { createRunnerEngines } from "../../src/composition/runner-engines.ts";
import { createDiskSelectionRepository } from "../../src/composition/selection-repository.ts";
import type { Finding } from "../../src/domain/finding/governance.ts";
import type {
  Check,
  Symptom,
  SymptomAddress,
} from "../../src/domain/language-layer/symptom-catalogue.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
} from "../../src/domain/records/upgrade/version-one-clauses.ts";
import type { ListedEntry } from "../../src/domain/repository/listed-entry.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath, type RepoPathRefused } from "../../src/domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../src/domain/rule-set/clause-address-types.ts";
import {
  TOOL_RULE_SET,
  createMemberClauseIndex,
} from "../../src/domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../src/domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../src/domain/settings/selection/selection-file.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { exceptionEntryParser } from "../../src/infrastructure/discipline-exceptions-folder/exception-records.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createNamedConfigurationRunLoader } from "../../src/infrastructure/engines/protocol/checks/load-named-configuration-run.ts";
import { runnerModuleAt } from "../../src/infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import {
  createCheckPieceSource,
  createSettingsSources,
} from "../../src/infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { mapLoadFailureToDetail } from "../../src/infrastructure/printed-report/load-failures/load-failure-text.ts";
import { createVersionOneEslintMeasurement } from "../../src/infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import { DEFAULT_ASSESSMENT } from "../../src/infrastructure/upgrade/version-one-settings/assessment.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const scratch = createDefaultScratchFilesPort();

const modules = createDefaultModuleLoaderPort({});

const RUNNER_ENGINES = createRunnerEngines({ runnerModuleOf: runnerModuleAt });

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const RAW_FINDING_REPO = absolutePathSchema.parse(
  `${INSTALL_ROOT}/artefacts/version-one-engine-pass-raw-finding`,
);

const ORACLE_REPO = absolutePathSchema.parse(
  `${INSTALL_ROOT}/artefacts/version-one-engine-pass-oracle`,
);

const UNPROJECTED_REPO = absolutePathSchema.parse(
  `${INSTALL_ROOT}/artefacts/version-one-engine-pass-unprojected`,
);

const AUTHORED_CLASS: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "authored-class-or-this",
  title: "Authored class or this",
  seen: "The class keyword in our code.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const AUTHORED_CLASS_ADDRESS: SymptomAddress = {
  ruleSet: TOOL_RULE_SET,
  name: "authored-class-or-this",
};

const CLASS_KEYWORD_CHECK: Check = {
  name: "class-keyword",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-keyword.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }, { name: "eslint" }],
};

const STATIC_MEMBERS_CHECK: Check = {
  name: "static-members-only",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/static-members-only.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }, { name: "eslint" }],
};

const REPO_PLATFORM: Omit<Parameters<typeof createSettingsSources>[0], "repoRoot"> = {
  fileText,
  path,
  directory: createDefaultDirectoryPort({}),
  installRoot: INSTALL_ROOT,
  moduleExtension: ".ts",
  toolRecordKinds: [],
};

const UNREAD_EXCEPTIONS = { read: vi.fn<ExceptionRepository["read"]>() };

const CHECK_PLATFORM: Omit<VersionOneCheckInput, "repoRoot" | "git" | "selectionRepository"> = {
  installRoot: INSTALL_ROOT,
  moduleExtension: ".ts",
  fileText,
  path,
  modules,
  assessment: DEFAULT_ASSESSMENT,
  exceptionEntryParser,
  exceptionRepository: UNREAD_EXCEPTIONS,
};

const UNUSED_GIT_OPERATIONS = {
  entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
};

const SELECTION_FILE =
  '{ "version": 1, "ruleSets": {}, "clauses": { "CD-14#class-syntax": "eslint", "CD-14#static-only-class": "eslint" } }\n';

const EXCEPTIONS =
  '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-14#class-syntax", "file": "src/kept.ts", "reason": "legacy class" }] }\n';

const TEAM_CONFIG =
  'import projection from "./disciplines.eslint.mjs";\n\nexport default [{ files: ["**/*.{ts,tsx,mts,cts}"] }, ...projection];\n';

const KEPT_SOURCE = "export class Kept {}\n";

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const PROJECTED = {
  outcome: "ok",
  value: [{ effect: "written", path: "disciplines.eslint.mjs" }],
};

const CLASS_ADDRESSES = ["CD-14#class-syntax", "CD-14#static-only-class"] as const;

const CARVED_TRACKED_TEXT = [
  "disciplines.json",
  "disciplines.eslint.mjs",
  "src/kept.ts",
  "eslint.config.mjs",
  "discipline-exceptions.json",
] as const;

const createCatalogueFixtures = (request: {
  readonly classSyntax: ClauseAddress;
  readonly staticOnlyClass: ClauseAddress;
}) => {
  const tool: ToolUpgradeCatalogue = {
    catalogue: {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [AUTHORED_CLASS],
      reviewOnlyChecks: [],
      namedBans: [],
      checks: [CLASS_KEYWORD_CHECK, STATIC_MEMBERS_CHECK],
    },
    versionOneClauses: createMemberClauseIndex({
      members: [
        {
          clause: request.classSyntax,
          sight: { kind: "one-symptom", symptom: AUTHORED_CLASS_ADDRESS },
          checks: [CLASS_KEYWORD_CHECK],
        },
        {
          clause: request.staticOnlyClass,
          sight: { kind: "one-symptom", symptom: AUTHORED_CLASS_ADDRESS },
          checks: [STATIC_MEMBERS_CHECK],
        },
      ],
    }),
  };

  const selection: ConsumerSelectionFile = {
    version: 1,
    ruleSets: [],
    clauses: createMemberClauseIndex({
      members: [
        { clause: request.classSyntax, choice: { state: "run", mechanism: "eslint" } },
        { clause: request.staticOnlyClass, choice: { state: "run", mechanism: "eslint" } },
      ],
    }),
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: createMemberClauseIndex({ members: [] }),
    checkEditions: "pinned",
  };

  return { tool, selection };
};

const createPassFixtures = (request: {
  readonly addresses: readonly ClauseAddress[];
  readonly file: RepoPath;
  readonly projectionFile: RepoPath;
}) => {
  const [classSyntax, staticOnlyClass] = request.addresses;
  const catalogueFixtures = createCatalogueFixtures({ classSyntax, staticOnlyClass });

  const upgradeInput = {
    engine: RUNNER_ENGINES.namedEngine,
    readPiece: createCheckPieceSource(REPO_PLATFORM),
    selection: catalogueFixtures.selection,
    versionOne: createVersionOneContent({ tool: catalogueFixtures.tool, teams: [] }),
    mapLoadFailureToDetail,
    measureVersionOne: createVersionOneEslintMeasurement({
      loadNamedConfigurationRun: createNamedConfigurationRunLoader({
        runnerModuleOf: runnerModuleAt,
        location: {
          mechanism: "eslint",
          installRoot: INSTALL_ROOT,
          moduleExtension: ".ts",
          modules,
          path,
        },
      }),
    }),
    projection: RUNNER_ENGINES.versionOneProjectionOf({
      ...REPO_PLATFORM,
      fileRemoval: createDefaultFileRemovalPort({}),
      modules,
      projectionFile: request.projectionFile,
    }),
  };

  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: classSyntax,
    mechanism: "eslint",
    file: request.file,
    reason: "legacy class",
  };

  const classFinding: Finding = {
    clause: classSyntax,
    file: request.file,
    anchor: { line: 1, column: 7 },
    snippet: "export class Kept {}",
    mechanism: "eslint",
  };

  return { ...catalogueFixtures, upgradeInput, carveOut, classFinding };
};

const createBeforeReading = (request: {
  readonly repoRoot: typeof INSTALL_ROOT;
  readonly upgradeInput: Omit<
    Parameters<typeof createUpgradeBefore>[0],
    "projectionFile" | "sources" | "check" | "settingsFile"
  >;
  readonly projectionFile: RepoPath;
  readonly selectionFile: RepoPath;
  readonly settingsFile: RepoPath;
  readonly trackedEntries: readonly ListedEntry[];
}) =>
  createUpgradeBefore({
    ...request.upgradeInput,
    projectionFile: request.projectionFile,
    settingsFile: request.settingsFile,
    sources: createSettingsSources({ ...REPO_PLATFORM, repoRoot: request.repoRoot }),
    check: {
      ...CHECK_PLATFORM,
      repoRoot: request.repoRoot,
      selectionRepository: createDiskSelectionRepository({
        ...REPO_PLATFORM,
        repoRoot: request.repoRoot,
        selectionFile: request.selectionFile,
      }),
      git: {
        ...UNUSED_GIT_OPERATIONS,
        trackedEntries: vi
          .fn<GitPort["trackedEntries"]>()
          .mockReturnValue({ outcome: "ok", value: request.trackedEntries }),
      },
    },
  });

const writeRepository = (request: {
  readonly repoRoot: typeof INSTALL_ROOT;
  readonly eslintConfig: string;
}) => [
  scratch.removeTree({ path: request.repoRoot }),
  scratch.makeDirectory({ path: `${request.repoRoot}/src` }),
  fileText.write({ path: `${request.repoRoot}/disciplines.json`, text: SELECTION_FILE }),
  fileText.write({ path: `${request.repoRoot}/discipline-exceptions.json`, text: EXCEPTIONS }),
  fileText.write({ path: `${request.repoRoot}/eslint.config.mjs`, text: request.eslintConfig }),
  fileText.write({ path: `${request.repoRoot}/src/kept.ts`, text: KEPT_SOURCE }),
];

afterAll(() => {
  scratch.removeTree({ path: RAW_FINDING_REPO });
  scratch.removeTree({ path: ORACLE_REPO });
  scratch.removeTree({ path: UNPROJECTED_REPO });
});

describe("the toolchain the version 1 engine pass runs on", () => {
  it("is ESLint 10.15.0 from the development install", async () => {
    const loaded = await loadEslintToolchain({
      peers: defaultEslintToolchainPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });

    assert(loaded.outcome === "ok", "the eslint-10 toolchain loads from the development install");
    expect(loaded.value.eslintVersion).toBe("10.15.0");
  });
});

describe("the version 1 engine pass over a real ESLint run of a repository that carves out src/kept.ts", () => {
  it("returns the class finding raw, though the projection it ran under carries the carve-out as a config override", async () => {
    const addresses = everyOk({ entries: CLASS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const paths = everyOk({ entries: CARVED_TRACKED_TEXT, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [selectionFile, projectionFile, file, eslintConfig, exceptionsFile] = paths.value;
    const fixtures = createPassFixtures({
      addresses: addresses.value,
      file,
      projectionFile,
    });
    const repoRoot = RAW_FINDING_REPO;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const before = createBeforeReading({
      settingsFile: settingsFile.value,
      repoRoot,
      upgradeInput: fixtures.upgradeInput,
      projectionFile,
      selectionFile,
      trackedEntries: [
        { kind: "file", path: selectionFile },
        { kind: "file", path: projectionFile },
        { kind: "file", path: file },
        { kind: "file", path: eslintConfig },
        { kind: "file", path: exceptionsFile },
      ],
    });
    const madeFiles = [
      ...writeRepository({ repoRoot, eslintConfig: TEAM_CONFIG }),
      await before.prepareProjections([fixtures.carveOut]),
    ];

    const findings = await before.enginePass.findingsFor({ records: [fixtures.carveOut] });

    expect([madeFiles, findings]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, PROJECTED],
      {
        outcome: "ok",
        value: {
          findings: [fixtures.classFinding],
          runs: [
            {
              mechanism: "eslint",
              coverableKinds: ["config-override", "inline-disable"],
              nativeExceptions: [],
            },
          ],
        },
      },
    ]);
  });

  it("lets the oracle credit the carve-out with the findings it holds", async () => {
    const addresses = everyOk({ entries: CLASS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const paths = everyOk({ entries: CARVED_TRACKED_TEXT, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [selectionFile, projectionFile, file, eslintConfig, exceptionsFile] = paths.value;
    const fixtures = createPassFixtures({
      addresses: addresses.value,
      file,
      projectionFile,
    });
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const before = createBeforeReading({
      settingsFile: settingsFile.value,
      repoRoot: ORACLE_REPO,
      upgradeInput: fixtures.upgradeInput,
      projectionFile,
      selectionFile,
      trackedEntries: [
        { kind: "file", path: selectionFile },
        { kind: "file", path: projectionFile },
        { kind: "file", path: file },
        { kind: "file", path: eslintConfig },
        { kind: "file", path: exceptionsFile },
      ],
    });
    const madeFiles = [
      ...writeRepository({ repoRoot: ORACLE_REPO, eslintConfig: TEAM_CONFIG }),
      await before.prepareProjections([fixtures.carveOut]),
    ];

    const oracle = createAnsweringOracle({
      enginePass: before.enginePass,
      versionOne: fixtures.upgradeInput.versionOne,
    });
    const answer = await oracle.answer({ records: [fixtures.carveOut] });

    expect([madeFiles, answer]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, PROJECTED],
      {
        outcome: "ok",
        value: [
          {
            kind: "file-carve-out",
            record: fixtures.carveOut,
            answer: { credit: "findings", checks: [CLASS_KEYWORD_CHECK] },
          },
        ],
      },
    ]);
  });
});

describe("the version 1 engine pass over a real ESLint run of a repository whose config does not include the projection", () => {
  it("fails the pass, since the run was not made", async () => {
    const addresses = everyOk({ entries: CLASS_ADDRESSES, resolve: createClauseAddress });
    const paths = everyOk<(typeof CARVED_TRACKED_TEXT)[number], RepoPath, RepoPathRefused>({
      entries: [
        "disciplines.json",
        "src/kept.ts",
        "eslint.config.mjs",
        "discipline-exceptions.json",
      ],
      resolve: createRepoPath,
    });
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(addresses.outcome === "ok");
    assert(paths.outcome === "ok");
    assert(projectionFile.outcome === "ok");
    const [selectionFile, file, eslintConfig, exceptionsFile] = paths.value;
    const unprojectingConfig = 'export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }];\n';
    const { upgradeInput, carveOut } = createPassFixtures({
      addresses: addresses.value,
      file,
      projectionFile: projectionFile.value,
    });
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const before = createBeforeReading({
      settingsFile: settingsFile.value,
      repoRoot: UNPROJECTED_REPO,
      upgradeInput,
      projectionFile: projectionFile.value,
      selectionFile,
      trackedEntries: [
        { kind: "file", path: selectionFile },
        { kind: "file", path: file },
        { kind: "file", path: eslintConfig },
        { kind: "file", path: exceptionsFile },
      ],
    });
    const madeFiles = [
      ...writeRepository({ repoRoot: UNPROJECTED_REPO, eslintConfig: unprojectingConfig }),
      await before.prepareProjections([carveOut]),
    ];

    const findings = await before.enginePass.findingsFor({ records: [carveOut] });

    expect([madeFiles, findings]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, PROJECTED],
      {
        outcome: "failed",
        error: {
          kind: "projection-not-current",
          file: "disciplines.eslint.mjs",
          state: "not-included",
        },
      },
    ]);
  });
});
