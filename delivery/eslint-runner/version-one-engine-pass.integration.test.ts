import { afterAll, assert, describe, expect, it, vi } from "vitest";

import type { GitPort } from "../../src/application/ports/git-port.ts";
import type { ExceptionRepository } from "../../src/application/ports/records/exception-repository.ts";
import type { FileCarveOutRecord } from "../../src/application/ports/upgrade/record-answer-oracle.ts";
import { createAnsweringOracle } from "../../src/application/upgrade/record-answers/answering-oracle.ts";
import { createUpgradeBefore } from "../../src/application/upgrade/record-answers/upgrade-before.ts";
import type { VersionOneCheckInput } from "../../src/application/upgrade/record-answers/version-one-check-input.ts";
import { runnerEnginesOver } from "../../src/composition/runner-engines.ts";
import { createDiskSelectionRepository } from "../../src/composition/selection-repository.ts";
import type { Finding } from "../../src/domain/finding/governance.ts";
import type {
  Check,
  Symptom,
  SymptomAddress,
} from "../../src/domain/language-layer/symptom-catalogue.ts";
import type { UpgradeCatalogue } from "../../src/domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath, type RepoPathRefused } from "../../src/domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../src/domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../src/domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../src/domain/settings/selection/selection-file.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { exceptionEntryParser } from "../../src/infrastructure/discipline-exceptions-folder/exception-records.ts";
import { DEFAULT_ASSESSMENT } from "../../src/infrastructure/disciplines-file/assessment.ts";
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
import { loadFailureDetail } from "../../src/infrastructure/printed-report/load-failures/load-failure-text.ts";
import { createVersionOneEslintMeasurement } from "../../src/infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const scratch = createDefaultScratchFilesPort();

const modules = createDefaultModuleLoaderPort({});

const RUNNER_ENGINES = runnerEnginesOver({ runnerModuleOf: runnerModuleAt });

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

const CLASS_KEYWORD_CHECK = {
  name: "class-keyword",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-keyword.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }, { name: "eslint" }],
} satisfies Omit<Check, "clause">;

const STATIC_MEMBERS_CHECK = {
  name: "static-members-only",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/static-members-only.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }, { name: "eslint" }],
} satisfies Omit<Check, "clause">;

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
  const classKeywordCheck: Check = { ...CLASS_KEYWORD_CHECK, clause: request.classSyntax };
  const staticMembersCheck: Check = { ...STATIC_MEMBERS_CHECK, clause: request.staticOnlyClass };

  const catalogues: readonly UpgradeCatalogue[] = [
    {
      ruleSet: TOOL_RULE_SET,
      catalogue: {
        principles: [],
        rules: [],
        cases: [],
        recipes: [],
        recordKinds: [],
        symptoms: [AUTHORED_CLASS],
        clauses: [
          { clause: request.classSyntax, sight: { kind: "one-symptom", symptom: AUTHORED_CLASS } },
          {
            clause: request.staticOnlyClass,
            sight: { kind: "one-symptom", symptom: AUTHORED_CLASS },
          },
        ],
        namedBans: [],
        checks: [classKeywordCheck, staticMembersCheck],
      },
      versionOneClauses: [
        {
          clause: request.classSyntax,
          sight: { kind: "one-symptom", symptom: AUTHORED_CLASS_ADDRESS },
          checks: [classKeywordCheck],
        },
        {
          clause: request.staticOnlyClass,
          sight: { kind: "one-symptom", symptom: AUTHORED_CLASS_ADDRESS },
          checks: [staticMembersCheck],
        },
      ],
    },
  ];

  const selection: ConsumerSelectionFile = {
    version: 1,
    ruleSets: [],
    clauses: [
      [request.classSyntax, { state: "run", mechanism: "eslint" }],
      [request.staticOnlyClass, { state: "run", mechanism: "eslint" }],
    ],
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: [],
    checkEditions: "pinned",
  };

  return { classKeywordCheck, catalogues, selection };
};

const createPassFixtures = (request: {
  readonly addresses: readonly ClauseAddress[];
  readonly file: RepoPath;
}) => {
  const [classSyntax, staticOnlyClass] = request.addresses;
  const catalogueFixtures = createCatalogueFixtures({ classSyntax, staticOnlyClass });

  const upgradeInput = {
    engine: RUNNER_ENGINES.namedEngine,
    readPiece: createCheckPieceSource(REPO_PLATFORM),
    selection: catalogueFixtures.selection,
    catalogues: catalogueFixtures.catalogues,
    loadFailureDetail,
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
    const [selectionFile, projectionFile, file] = paths.value;
    const fixtures = createPassFixtures({ addresses: addresses.value, file });
    const repoRoot = RAW_FINDING_REPO;
    const before = createUpgradeBefore({
      ...fixtures.upgradeInput,
      projectionFile,
      sources: createSettingsSources({ ...REPO_PLATFORM, repoRoot }),
      check: {
        ...CHECK_PLATFORM,
        repoRoot,
        selectionRepository: createDiskSelectionRepository({
          ...REPO_PLATFORM,
          repoRoot,
          selectionFile,
        }),
        git: {
          ...UNUSED_GIT_OPERATIONS,
          trackedPaths: vi
            .fn<GitPort["trackedPaths"]>()
            .mockReturnValue({ outcome: "ok", value: paths.value }),
        },
      },
    });
    const madeFiles = [
      scratch.removeTree({ path: repoRoot }),
      scratch.makeDirectory({ path: `${repoRoot}/src` }),
      fileText.write({ path: `${repoRoot}/disciplines.json`, text: SELECTION_FILE }),
      fileText.write({ path: `${repoRoot}/discipline-exceptions.json`, text: EXCEPTIONS }),
      fileText.write({ path: `${repoRoot}/eslint.config.mjs`, text: TEAM_CONFIG }),
      fileText.write({ path: `${repoRoot}/src/kept.ts`, text: KEPT_SOURCE }),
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
    const [selectionFile, projectionFile, file] = paths.value;
    const fixtures = createPassFixtures({ addresses: addresses.value, file });
    const before = createUpgradeBefore({
      ...fixtures.upgradeInput,
      projectionFile,
      sources: createSettingsSources({ ...REPO_PLATFORM, repoRoot: ORACLE_REPO }),
      check: {
        ...CHECK_PLATFORM,
        repoRoot: ORACLE_REPO,
        selectionRepository: createDiskSelectionRepository({
          ...REPO_PLATFORM,
          repoRoot: ORACLE_REPO,
          selectionFile,
        }),
        git: {
          ...UNUSED_GIT_OPERATIONS,
          trackedPaths: vi
            .fn<GitPort["trackedPaths"]>()
            .mockReturnValue({ outcome: "ok", value: paths.value }),
        },
      },
    });
    const madeFiles = [
      scratch.removeTree({ path: ORACLE_REPO }),
      scratch.makeDirectory({ path: `${ORACLE_REPO}/src` }),
      fileText.write({ path: `${ORACLE_REPO}/disciplines.json`, text: SELECTION_FILE }),
      fileText.write({ path: `${ORACLE_REPO}/discipline-exceptions.json`, text: EXCEPTIONS }),
      fileText.write({ path: `${ORACLE_REPO}/eslint.config.mjs`, text: TEAM_CONFIG }),
      fileText.write({ path: `${ORACLE_REPO}/src/kept.ts`, text: KEPT_SOURCE }),
      await before.prepareProjections([fixtures.carveOut]),
    ];

    const oracle = createAnsweringOracle({
      enginePass: before.enginePass,
      catalogues: fixtures.catalogues,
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
            answer: { credit: "findings", checks: [fixtures.classKeywordCheck] },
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
    const [selectionFile, file] = paths.value;
    const unprojectingConfig = 'export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }];\n';
    const { upgradeInput, carveOut } = createPassFixtures({ addresses: addresses.value, file });
    const platform = { ...REPO_PLATFORM, repoRoot: UNPROJECTED_REPO };
    const before = createUpgradeBefore({
      ...upgradeInput,
      projectionFile: projectionFile.value,
      sources: createSettingsSources(platform),
      check: {
        ...CHECK_PLATFORM,
        repoRoot: UNPROJECTED_REPO,
        selectionRepository: createDiskSelectionRepository({ ...platform, selectionFile }),
        git: {
          ...UNUSED_GIT_OPERATIONS,
          trackedPaths: vi
            .fn<GitPort["trackedPaths"]>()
            .mockReturnValue({ outcome: "ok", value: paths.value }),
        },
      },
    });
    const madeFiles = [
      scratch.removeTree({ path: UNPROJECTED_REPO }),
      scratch.makeDirectory({ path: `${UNPROJECTED_REPO}/src` }),
      fileText.write({ path: `${UNPROJECTED_REPO}/disciplines.json`, text: SELECTION_FILE }),
      fileText.write({ path: `${UNPROJECTED_REPO}/discipline-exceptions.json`, text: EXCEPTIONS }),
      fileText.write({ path: `${UNPROJECTED_REPO}/eslint.config.mjs`, text: unprojectingConfig }),
      fileText.write({ path: `${UNPROJECTED_REPO}/src/kept.ts`, text: KEPT_SOURCE }),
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
