import { assert, describe, expect, it, vi } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { areAbsolutePaths } from "../../../../../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import { createTeamRuleSet, TOOL_RULE_SET } from "../../../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import type { LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { editionSchema } from "../../../../content-files/edition.ts";
import { createDefaultFileRemovalPort } from "../../../../node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort, createPathPort } from "../../../../node/path-port.ts";
import type { RuleContext } from "../../../protocol/plugin-rules/rule-sites.ts";
import ESLINT_CD_14_PIECE from "../../authored-class-or-this/class-keyword/piece.json" with { type: "json" };
import type { RuleState } from "../eslint-port/config-reading.ts";
import { type FileReading, QueryInstance } from "../eslint-port/config-reading.ts";
import type { EslintPort } from "../eslint-port/eslint-port.ts";
import type { GovernanceInstance } from "../eslint-port/governed-rules.ts";
import { MISNAMED_DISABLE_RULE_ID } from "../lint-findings/misnamed-disable-rule.ts";
import type { CheckedFile } from "../native-exceptions/checks-rule-effects.ts";
import { WHOLE_FILE_LISTENER } from "../native-exceptions/inline-config-rule.ts";
import { createEslintBinding } from "../pieces/eslint-binding.ts";
import { createEslintPieceSettings } from "../pieces/eslint-piece-settings.ts";
import { eslintPluginModuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { createChecksProjectionText } from "../projection/checks-projection.ts";
import {
  createEslintProjectionFiles,
  type EslintProjectionFiles,
} from "../projection/projection-kinds.ts";
import type { CurrentProjection, ProjectionFiles } from "../projection/projection.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import { createReusedRulePort } from "../toolchain/reused-rules.ts";
import type { ChecksRunnerPorts, ReadReplacedRuleId } from "./checks-ports.ts";
import type { ChecksRepository } from "./checks-repository.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
  mapBindingsToReplacedRuleIds,
  runNamedConfiguration,
} from "./checks-runner.ts";

const DECLARATION_TEXT =
  "declare const projection: readonly unknown[];\nexport default projection;\n";

const SILENT_BOUNDARY: EslintMajorBoundary = {
  nearestLookup: { flags: [] },
  declarationText: DECLARATION_TEXT,
};

const eslint: EslintPort = {
  boundary: SILENT_BOUNDARY,
  reusedRuleSources: {
    readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),

    read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "ok",
      value: { read: vi.fn<ReusedRulePort["read"]>() },
    }),
  },
  createQueryInstance: vi.fn<EslintPort["createQueryInstance"]>(),
  createGovernanceInstance: vi.fn<EslintPort["createGovernanceInstance"]>(),
  ignoredByConfig: vi.fn<EslintPort["ignoredByConfig"]>(),
  ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
  lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>(),
};

const path = createDefaultPathPort({});

const modules: ModuleLoaderPort = { load: vi.fn<ModuleLoaderPort["load"]>() };

const RUNNER_REQUEST = {
  ports: {
    readReplacedRuleId: vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined),
    repositoryAt: vi.fn<ChecksRunnerPorts["repositoryAt"]>(),
    coreInstall: vi.fn<ChecksRunnerPorts["coreInstall"]>(),
    modules,
    path,
    eslint,
  },
  platform: {
    fileText: createDefaultFileTextPort({}),
    fileRemoval: createDefaultFileRemovalPort({}),
    modules,
    path,
    eslint,
    moduleExtension: ".ts",
  },
} as const;

const REQUEST = {
  checks: [],
  judged: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  projectionKind: "mjs",
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  uncheckedPaths: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<NamedEslintRunRequest, "trackedPaths" | "repoRoot" | "installRoot">;

const NOTHING_FOUND = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
} as const;

const CLASS_KEYWORD_ANSWER = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
  check: "class-keyword",
} as const;

const CLASS_LINT_MESSAGE = {
  ruleId: "hone/authored-class-or-this#class-keyword",
  line: 1,
  column: 1,
  message: "class",
};

const INSTALL_ROOT = "/install";

const REPO_ROOT = "/repo";

describe("createRequestChecksRunner", () => {
  it("continues when a nested repository holds files and no checks are selected", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const built = {
      nestedSource: "vendor/lib/src/a.ts",
      nestedSettings: "vendor/lib/hone.config.json",
    } as const;
    assert(areRepoPaths(built));
    const { nestedSource, nestedSettings } = built;

    const runner = createRequestChecksRunner({
      ...RUNNER_REQUEST,
      projectionFiles,
    });

    const run = await runner.run({
      ...REQUEST,
      repoRoot,
      installRoot,
      trackedPaths: [nestedSettings, nestedSource],
    });

    expect(run).toEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, projection: "current", slices: [] },
    });
  });

  it("reports a current projection and no findings when no check runs on ESLint", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const built = createRepoPath("src/a.ts");
    assert(built.outcome === "ok");
    const sourceA = built.value;

    const runner = createRequestChecksRunner({
      ...RUNNER_REQUEST,
      projectionFiles,
    });

    const run = await runner.run({
      ...REQUEST,
      repoRoot,
      installRoot,
      trackedPaths: [sourceA],
    });

    expect(run).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [],
      },
    });
  });
});

const WALKER_SHAPED_BINDING = {
  address: "test-switched-off#skipped-tests",
  ruleSet: TOOL_RULE_SET,
  engine: "eslint",
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
  settings: { module: "skipped-tests.ts" },
  checkOptions: { kind: "piece" },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

describe("createRequestChecksRunner, an ESLint binding whose settings are not an ESLint piece's", () => {
  it("refuses the run, naming the piece and why", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const refused = createEslintPieceSettings({
      settings: WALKER_SHAPED_BINDING.settings,
      edition: firstEdition.value,
    });
    assert(refused.outcome === "failed");
    const projectionFiles = createEslintProjectionFiles();
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
    assert(areAbsolutePaths(roots));
    const runner = createRequestChecksRunner({
      ...RUNNER_REQUEST,
      projectionFiles,
    });

    const run = await runner.run({
      ...REQUEST,
      ...roots,
      judged: [{ binding: { ...WALKER_SHAPED_BINDING, edition: firstEdition.value }, files: [] }],
      trackedPaths: [],
    });

    expect(run).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: WALKER_SHAPED_BINDING.pieceRoot,
          detail: refused.error,
        },
      ],
    });
  });

  it("refuses to project, naming the piece and why", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const refused = createEslintPieceSettings({
      settings: WALKER_SHAPED_BINDING.settings,
      edition: firstEdition.value,
    });
    assert(refused.outcome === "failed");
    const projectionFiles = createEslintProjectionFiles();
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
    assert(areAbsolutePaths(roots));
    const runner = createRequestChecksRunner({
      ...RUNNER_REQUEST,
      projectionFiles,
    });

    const projected = await runner.project({
      ...REQUEST,
      ...roots,
      judged: [{ binding: { ...WALKER_SHAPED_BINDING, edition: firstEdition.value }, files: [] }],
      trackedPaths: [],
    });

    expect(projected).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: WALKER_SHAPED_BINDING.pieceRoot,
          detail: refused.error,
        },
      ],
    });
  });
});

const REAL_INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

const SCRATCH_REPO_ROOT = absolutePathSchema.parse(`${REAL_INSTALL_ROOT}/artefacts/scratch`);

const CLASS_KEYWORD_CHECK: EngineCheck = {
  name: "class-keyword",
  symptom: {
    ruleSet: TOOL_RULE_SET,
    name: "authored-class-or-this",
    title: "Authored class or this",
  },
  engines: [{ name: "walker" }, { name: "eslint" }],
};

const CLASS_PROJECTED = {
  ruleSet: TOOL_RULE_SET,
  reported: [],
  symptom: "authored-class-or-this",
  check: "class-keyword",
  ruleId: "hone/authored-class-or-this#class-keyword",
  options: [],
};

const CHECKS_MODULE_TEXT =
  'import hone from "../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];\n';

const ROOT_SLICE = {
  typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
  testFiles: DEFAULT_TEST_FILES,
  sliceDirectory: undefined,
};

const CURRENT_PROJECTION_TEXT = createChecksProjectionText({
  kind: "mjs",
  checksImport: "./hone.eslint.checks.mjs",
  ...ROOT_SLICE,
  checks: [CLASS_PROJECTED],
  answered: [],
});

const CLASS_BINDING = {
  address: "authored-class-or-this#class-keyword",
  ruleSet: TOOL_RULE_SET,
  engine: "eslint",
  checkOptions: { kind: "piece" },
  pieceRoot: `${REAL_INSTALL_ROOT}/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword`,
  settings: ESLINT_CD_14_PIECE.settings,
  anchor: { kind: "keyword", keyword: "class" },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

const SELECTING_THE_CLASS_CHECK = {
  repoRoot: SCRATCH_REPO_ROOT,
  installRoot: REAL_INSTALL_ROOT,
  checks: [CLASS_KEYWORD_CHECK],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: "nearest-to-file",
  projectionKind: "mjs",
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  uncheckedPaths: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<NamedEslintRunRequest, "judged" | "trackedPaths">;

const createClassCheckRequest = (paths: { readonly kept: RepoPath }) => ({
  ...SELECTING_THE_CLASS_CHECK,
  trackedPaths: [paths.kept],
});

const CONFIGURED_ON: RuleState = { state: "configured", severity: 2, options: [] };

const RULE_ABSENT: RuleState = { state: "rule-absent" };

const PROJECTION_WRITTEN_AS_PROJECT_WOULD: CurrentProjection = {
  presence: "present",
  text: CURRENT_PROJECTION_TEXT,
};

const PROJECTION_THAT_DIFFERS: CurrentProjection = {
  presence: "present",
  text: `${CURRENT_PROJECTION_TEXT}\n`,
};

const PROJECTION_NOT_WRITTEN: CurrentProjection = { presence: "absent" };

const DECLARATION_PRESENT: CurrentProjection = { presence: "present", text: DECLARATION_TEXT };

const CHECKS_MODULE_PRESENT: CurrentProjection = { presence: "present", text: CHECKS_MODULE_TEXT };

const createRootReads = (request: { readonly current: CurrentProjection }) =>
  vi
    .fn<ProjectionFiles["readAt"]>()
    .mockReturnValueOnce({ outcome: "ok", value: request.current })
    .mockReturnValueOnce({ outcome: "ok", value: CHECKS_MODULE_PRESENT })
    .mockReturnValueOnce({ outcome: "ok", value: DECLARATION_PRESENT })
    .mockReturnValueOnce({ outcome: "ok", value: DECLARATION_PRESENT });

const createHeldProjectionFiles = (request: {
  readonly readAt: ProjectionFiles["readAt"];
}): ProjectionFiles => ({
  readAt: request.readAt,
  writeAt: vi.fn<ProjectionFiles["writeAt"]>(),
  removeAt: vi.fn<ProjectionFiles["removeAt"]>(),
});

const createRepositoryHolding = (request: {
  readonly readAt: ProjectionFiles["readAt"];
}): ChecksRepository => ({
  projectionFiles: createHeldProjectionFiles(request),
  packageScriptsAt: vi.fn<ChecksRepository["packageScriptsAt"]>(),
  suppressionsAt: vi.fn<ChecksRepository["suppressionsAt"]>(),
  sourceLines: vi.fn<ChecksRepository["sourceLines"]>(),
});

const createCheckedReading = (states: CheckedFile["states"]): FileReading => ({
  configFile: { kind: "none" },
  setting: { outcome: "ok", value: { ignored: "checked", states } },
});

const CLASS_RULE_ON = createCheckedReading([
  { ruleId: "hone/authored-class-or-this#class-keyword", state: CONFIGURED_ON },
]);

const CLASS_RULE_ABSENT = createCheckedReading([
  { ruleId: "hone/authored-class-or-this#class-keyword", state: RULE_ABSENT },
]);

const NAMED_CLASS_RULE_ABSENT = createCheckedReading([
  { ruleId: "hone/no-class", state: RULE_ABSENT },
]);

const IGNORED_READING: FileReading = {
  configFile: { kind: "none" },
  setting: { outcome: "ok", value: { ignored: "ignored" } },
};

const createQueryReading = (
  readings: readonly (readonly [RepoPath, FileReading])[],
): QueryInstance => ({
  read: vi.fn<QueryInstance["read"]>().mockResolvedValue(new Map(readings)),
  readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>(),
});

const lintingNothing = (): GovernanceInstance => ({
  lintFiles: vi
    .fn<GovernanceInstance["lintFiles"]>()
    .mockResolvedValue({ outcome: "ok", value: [] }),
});

const createQueryRequest = (stubs: {
  readonly readAt: ProjectionFiles["readAt"];
  readonly governance: GovernanceInstance;
  readonly fileText: FileTextPort;
  readonly query: QueryInstance;
  readonly repository?: Partial<ChecksRepository>;
  readonly projectionFiles: EslintProjectionFiles;
}): Parameters<typeof createRequestChecksRunner>[0] => {
  const realModules = createDefaultModuleLoaderPort({});
  const stubbedEslint: EslintPort = {
    boundary: SILENT_BOUNDARY,
    reusedRuleSources: {
      readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),

      read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
        outcome: "ok",
        value: { read: vi.fn<ReusedRulePort["read"]>() },
      }),
    },
    createQueryInstance: vi.fn<EslintPort["createQueryInstance"]>().mockReturnValue(stubs.query),
    createGovernanceInstance: vi
      .fn<EslintPort["createGovernanceInstance"]>()
      .mockReturnValue(stubs.governance),
    ignoredByConfig: vi.fn<EslintPort["ignoredByConfig"]>(),
    ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
    lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>(),
  };
  return {
    projectionFiles: stubs.projectionFiles,
    ports: {
      readReplacedRuleId: vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined),
      repositoryAt: vi
        .fn<ChecksRunnerPorts["repositoryAt"]>()
        .mockReturnValue({ ...createRepositoryHolding(stubs), ...stubs.repository }),
      coreInstall: vi
        .fn<ChecksRunnerPorts["coreInstall"]>()
        .mockReturnValue({ outcome: "ok", value: { form: "source" } }),
      modules: realModules,
      path,
      eslint: stubbedEslint,
    },
    platform: {
      fileText: stubs.fileText,
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: realModules,
      path,
      eslint: stubbedEslint,
      moduleExtension: ".ts",
    },
  };
};

const createQueryRunner = (stubs: Parameters<typeof createQueryRequest>[0]) =>
  createRequestChecksRunner(createQueryRequest(stubs));

const createProjectionReadingRunner = (stubs: {
  readonly projectionFiles: EslintProjectionFiles;
  readonly readAt: ProjectionFiles["readAt"];
  readonly readings: Parameters<typeof createQueryReading>[0];
  readonly governance: GovernanceInstance;
  readonly fileText: FileTextPort;
}) => createQueryRunner({ ...stubs, query: createQueryReading(stubs.readings) });

const createProjectionRunner = (stubs: {
  readonly projectionFiles: EslintProjectionFiles;
  readonly readAt: ProjectionFiles["readAt"];
  readonly readings: Parameters<typeof createQueryReading>[0];
  readonly governance: GovernanceInstance;
}) => createProjectionReadingRunner({ ...stubs, fileText: createDefaultFileTextPort({}) });

describe("runNamedConfiguration, run against the projection at the configuration file it is named", () => {
  it("names each nested version 1 folder whose own lint config leaves the projection out of effect", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const disciplinesProjection = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesProjection.outcome === "ok");
    const built = {
      kept: "kept.ts",
      folder: "vendor/lib",
      source: "vendor/lib/src/a.ts",
      settings: "vendor/lib/disciplines.json",
      eslintConfig: "vendor/lib/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, folder, source, settings, eslintConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const checksRunnerRequest = createQueryRequest({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_NOT_WRITTEN }),
      governance: lintingNothing(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [kept, createCheckedReading([{ ruleId: "hone/no-class", state: CONFIGURED_ON }])],
        [source, NAMED_CLASS_RULE_ABSENT],
      ]),
    });

    const measured = await runNamedConfiguration({
      ...checksRunnerRequest,
      run: {
        ...createClassCheckRequest({ kept }),
        judged: [
          { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept, source] },
        ],
        trackedPaths: [kept, settings, eslintConfig, source],
      },
      names: {
        settingsFile: "disciplines.json",
        configuration: disciplinesProjection.value,
        packageFiles: [],
        ruleIds: new Map([["authored-class-or-this#class-keyword", "hone/no-class"]]),
      },
    });

    assert(measured.outcome === "ok");
    expect(measured.value.report).toEqual({
      ...NOTHING_FOUND,
      projection: "not-included",
      cause: { kind: "eslint-file-outside-projection" },
      projectionFile: disciplinesProjection.value,
      slices: [],
      unprojectedFolders: [{ folder, selectionFolder: folder }],
    });
  });

  it("reports each given package file whose projection is not in effect as an unapplied slice", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const root = createRepoPath("kept.ts");
    assert(root.outcome === "ok");
    const kept = root.value;
    const projected = {
      disciplinesProjection: "disciplines.eslint.mjs",
      webSource: "packages/web/src/a.ts",
      webProjection: "packages/web/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(projected));
    const { disciplinesProjection, webSource, webProjection } = projected;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const checksRunnerRequest = createQueryRequest({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_NOT_WRITTEN }),
      governance: lintingNothing(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[webSource, NAMED_CLASS_RULE_ABSENT]]),
    });

    const measured = await runNamedConfiguration({
      ...checksRunnerRequest,
      run: {
        ...createClassCheckRequest({ kept }),
        judged: [
          { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [webSource] },
        ],
        trackedPaths: [webSource],
      },
      names: {
        settingsFile: "disciplines.json",
        configuration: disciplinesProjection,
        packageFiles: [webProjection],
        ruleIds: new Map([["authored-class-or-this#class-keyword", "hone/no-class"]]),
      },
    });

    assert(measured.outcome === "ok");
    expect(measured.value.unappliedSlices).toEqual([webProjection]);
  });

  it("reads the projection as current at the configuration file it is named, and reports it not included when the rule is absent there", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const root = createRepoPath("kept.ts");
    assert(root.outcome === "ok");
    const kept = root.value;
    const projected = {
      disciplinesProjection: "disciplines.eslint.mjs",
      webProjection: "packages/web/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(projected));
    const { disciplinesProjection, webProjection } = projected;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const checksRunnerRequest = createQueryRequest({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_NOT_WRITTEN }),
      governance: lintingNothing(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[kept, NAMED_CLASS_RULE_ABSENT]]),
    });

    const measured = await runNamedConfiguration({
      ...checksRunnerRequest,
      run: {
        ...createClassCheckRequest({ kept }),
        judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
        trackedPaths: [kept],
      },
      names: {
        settingsFile: "disciplines.json",
        configuration: disciplinesProjection,
        packageFiles: [webProjection],
        ruleIds: new Map([["authored-class-or-this#class-keyword", "hone/no-class"]]),
      },
    });

    assert(measured.outcome === "ok");
    expect(measured.value.report).toEqual({
      ...NOTHING_FOUND,
      projection: "not-included",
      cause: { kind: "eslint-rule-unconfigured", ruleId: "hone/no-class" },
      projectionFile: "disciplines.eslint.mjs",
      slices: [],
    });
  });
});

const TYPED_CHECKS_PRESENT: CurrentProjection = {
  presence: "present",
  text: 'import hone from "../../src/eslint-plugin.ts";\nconst checks: {\n  name: string;\n  files: string[];\n  ignores?: string[];\n  plugins?: Record<string, object>;\n  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;\n}[] = [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.ts", "hone.eslint.checks.ts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];\nexport default checks;\n',
};

describe("createRequestChecksRunner, reporting the state of hone.eslint.ts for the ts projection kind", () => {
  it("compares hone.eslint.ts and the checks file it imports, reports them current and lints the files it is given when they are what project would write", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const { configuration: typedProjection } = projectionFiles.checks.ts;
    const paths = { kept: built.value, typedProjection };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const typedProjectionPresent: CurrentProjection = {
      presence: "present",
      text: 'import checks from "./hone.eslint.checks.js";\nconst projection: {\n  name: string;\n  files: string[];\n  ignores?: string[];\n  plugins?: Record<string, object>;\n  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;\n}[] = [...checks];\nexport default projection;\n',
    };
    const governance = lintingNothing();
    const readAt = vi
      .fn<ProjectionFiles["readAt"]>()
      .mockReturnValueOnce({ outcome: "ok", value: typedProjectionPresent })
      .mockReturnValueOnce({ outcome: "ok", value: TYPED_CHECKS_PRESENT });
    const runner = createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      governance,
      repository: {
        projectionFiles: {
          readAt,
          writeAt: vi.fn<ProjectionFiles["writeAt"]>(),
          removeAt: vi.fn<ProjectionFiles["removeAt"]>(),
        },
      },
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "ts",
      trackedPaths: [paths.kept, paths.typedProjection],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({
      outcome,
      compared: readAt.mock.calls,
      linted,
    }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [],
        },
      },
      compared: [[{ file: "hone.eslint.ts" }], [{ file: "hone.eslint.checks.ts" }]],
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("fails naming the checks file it cannot read and lints nothing", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const { configuration: typedProjection, checks: typedChecks } = projectionFiles.checks.ts;
    const paths = { kept: built.value, typedProjection };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const runner = createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      governance,
      repository: {
        projectionFiles: {
          readAt: vi
            .fn<ProjectionFiles["readAt"]>()
            .mockReturnValueOnce({ outcome: "ok", value: { presence: "absent" } })
            .mockReturnValueOnce({
              outcome: "failed",
              error: { kind: "file-unreadable", file: typedChecks, detail: "EACCES" },
            }),
          writeAt: vi.fn<ProjectionFiles["writeAt"]>(),
          removeAt: vi.fn<ProjectionFiles["removeAt"]>(),
        },
      },
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "ts",
      trackedPaths: [paths.kept, paths.typedProjection],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "failed",
        error: [{ kind: "file-unreadable", file: "hone.eslint.checks.ts", detail: "EACCES" }],
      },
      linted: [],
    });
  });

  it("reports hone.eslint.ts out of date when it differs from what project would write", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const runner = createProjectionRunner({
      projectionFiles,
      readAt: vi
        .fn<ProjectionFiles["readAt"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { presence: "present", text: "export default [];\n" },
        })
        .mockReturnValueOnce({ outcome: "ok", value: TYPED_CHECKS_PRESENT }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "ts",
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.ts",
        slices: [],
      },
    });
  });

  it("reports hone.eslint.ts and its checks file missing, and lints nothing, when only the mjs kind's files are written", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const runner = createProjectionRunner({
      projectionFiles,
      readAt: vi
        .fn<ProjectionFiles["readAt"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent" } }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "ts",
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "missing",
          projectionFile: "hone.eslint.ts",
          slices: [{ file: "hone.eslint.checks.ts", state: "missing" }],
        },
      },
      linted: [],
    });
  });
});

const INLINE_CLASS_DISABLE = {
  ruleId: "hone-core/inline-config",
  messageId: "inline-disable",
  line: 1,
  column: 1,
  message: "// eslint-disable-next-line hone/authored-class-or-this#class-keyword",
};

const INLINE_CLASS_DISABLE_AT_KEPT = {
  kind: "inline-disable",
  file: "kept.ts",
  line: 1,
  text: "// eslint-disable-next-line hone/authored-class-or-this#class-keyword",
  reach: "one-check",
  extent: "lines",
  check: "authored-class-or-this#class-keyword",
};

describe("createRequestChecksRunner, reporting the state of hone.eslint.mjs from the repository's reader", () => {
  it("reports a missing projection, and lints nothing, when hone.eslint.mjs is not written", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_NOT_WRITTEN }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "missing",
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
      linted: [],
    });
  });

  it("reports an out-of-date projection, and still lints the files, when hone.eslint.mjs differs from what project would write", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "out-of-date",
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("reports the projection current, and lints the files, when hone.eslint.mjs is what project would write and the team's config enables the check", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [],
        },
      },
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("reports a suppression entry from eslint-suppressions.json in the report's native exceptions, beside the hit it does not remove", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", suppressions: "eslint-suppressions.json" } as const;
    assert(areRepoPaths(built));
    const { kept, suppressions } = built;
    const paths = { kept, suppressions };
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ filePath: `${SCRATCH_REPO_ROOT}/kept.ts`, messages: [CLASS_LINT_MESSAGE] }],
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      governance: { lintFiles },
      repository: {
        sourceLines: vi
          .fn<ChecksRepository["sourceLines"]>()
          .mockReturnValue({ outcome: "ok", value: ["class Kept {}"] }),
        suppressionsAt: vi.fn<ChecksRepository["suppressionsAt"]>().mockReturnValue({
          outcome: "ok",
          value: { "kept.ts": { "hone/authored-class-or-this#class-keyword": { count: 1 } } },
        }),
      },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [
        { binding: { ...CLASS_BINDING, edition: editionSchema.parse("1") }, files: [paths.kept] },
      ],
      trackedPaths: [paths.kept, paths.suppressions],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "kept.ts",
            check: "authored-class-or-this#class-keyword",
            anchor: { line: 1, column: 0 },
            snippet: "class Kept {}",
          },
        ],
        nativeExceptions: [
          {
            kind: "suppression-entry",
            file: "kept.ts",
            location: "eslint-suppressions.json",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [{ file: "kept.ts", check: "authored-class-or-this#class-keyword" }],
        inapplicable: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    });
  });

  it("still reads the tracked suppressions file and package.json when it is given no file to check", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      manifest: "package.json",
      suppressions: "eslint-suppressions.json",
    } as const;
    assert(areRepoPaths(built));
    const paths = { kept: built.kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const packageScriptsAt = vi
      .fn<ChecksRepository["packageScriptsAt"]>()
      .mockReturnValue({ outcome: "ok", value: { "lint:suppress": "eslint --suppress-all ." } });
    const suppressionsAt = vi.fn<ChecksRepository["suppressionsAt"]>().mockReturnValue({
      outcome: "ok",
      value: { "kept.ts": { "hone/authored-class-or-this#class-keyword": { count: 1 } } },
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([]),
      governance: lintingNothing(),
      repository: { packageScriptsAt, suppressionsAt },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [] }],
      trackedPaths: [built.manifest, built.suppressions],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        nativeExceptions: [
          {
            kind: "suppression-entry",
            file: "kept.ts",
            location: "eslint-suppressions.json",
            check: "authored-class-or-this#class-keyword",
          },
          {
            kind: "command-line-option",
            location: "package.json",
            script: "lint:suppress",
            option: "--suppress-all",
            cause: { kind: "weakens-run" },
            check: "authored-class-or-this#class-keyword",
          },
        ],
        projection: "current",
        slices: [],
      },
    });
  });

  it("finds no exception in a script naming the config that governs every checked file", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", manifest: "package.json" } as const;
    assert(areRepoPaths(built));
    const paths = { kept: built.kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const packageScriptsAt = vi
      .fn<ChecksRepository["packageScriptsAt"]>()
      .mockReturnValue({ outcome: "ok", value: { lint: "eslint --config eslint.config.mjs ." } });
    const reading: FileReading = {
      ...CLASS_RULE_ON,
      configFile: { kind: "found", path: `${SCRATCH_REPO_ROOT}/eslint.config.mjs` },
    };

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[built.kept, reading]]),
      governance: lintingNothing(),
      repository: { packageScriptsAt },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      trackedPaths: [built.manifest],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, projection: "current", slices: [] },
    });
    expect(packageScriptsAt).toHaveBeenCalledOnce();
  });

  it("reports the exceptions the query finds before the inline directives the governance lint finds", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", ignored: "ignored.ts" } as const;
    assert(areRepoPaths(built));
    const paths = { kept: built.kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ filePath: `${SCRATCH_REPO_ROOT}/kept.ts`, messages: [INLINE_CLASS_DISABLE] }],
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [built.ignored, IGNORED_READING],
        [built.kept, CLASS_RULE_ON],
      ]),
      governance: { lintFiles },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [
        {
          binding: { ...CLASS_BINDING, edition: firstEdition.value },
          files: [built.ignored, built.kept],
        },
      ],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        nativeExceptions: [
          { kind: "ignore", file: "ignored.ts", check: "authored-class-or-this#class-keyword" },
          INLINE_CLASS_DISABLE_AT_KEPT,
        ],
        measured: [{ check: "authored-class-or-this#class-keyword", file: "kept.ts" }],
        projection: "current",
        slices: [],
      },
    });
  });

  it("reports the inline directives the governance lint finds before the suppression entries", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", suppressions: "eslint-suppressions.json" } as const;
    assert(areRepoPaths(built));
    const paths = { kept: built.kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ filePath: `${SCRATCH_REPO_ROOT}/kept.ts`, messages: [INLINE_CLASS_DISABLE] }],
    });
    const suppressionsAt = vi.fn<ChecksRepository["suppressionsAt"]>().mockReturnValue({
      outcome: "ok",
      value: { "kept.ts": { "hone/authored-class-or-this#class-keyword": { count: 1 } } },
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      governance: { lintFiles },
      repository: { suppressionsAt },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      trackedPaths: [built.kept, built.suppressions],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        nativeExceptions: [
          INLINE_CLASS_DISABLE_AT_KEPT,
          {
            kind: "suppression-entry",
            file: "kept.ts",
            location: "eslint-suppressions.json",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [{ check: "authored-class-or-this#class-keyword", file: "kept.ts" }],
        projection: "current",
        slices: [],
      },
    });
  });

  it("names a disable that names the rule id its port says a check replaced, with that check's rule id", async () => {
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "ok",
      value: [
        {
          filePath: `${SCRATCH_REPO_ROOT}/kept.ts`,
          messages: [
            {
              ruleId: MISNAMED_DISABLE_RULE_ID,
              messageId: "misnamed",
              line: 1,
              column: 1,
              message: "// eslint-disable-next-line hone/retired-rule",
            },
          ],
        },
      ],
    });
    const request = createQueryRequest({
      projectionFiles: createEslintProjectionFiles(),
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[kept.value, CLASS_RULE_ON]]),
      governance: { lintFiles },
    });
    const readReplacedRuleId = vi.fn<ReadReplacedRuleId>().mockReturnValue("hone/retired-rule");

    const outcome = await createRequestChecksRunner({
      ...request,
      ports: { ...request.ports, readReplacedRuleId },
    }).run({
      ...createClassCheckRequest({ kept: kept.value }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept.value] }],
    });

    assert(outcome.outcome === "ok");
    expect(outcome.value.misnamedRuleIds).toEqual([
      {
        kind: "version-1-id",
        ruleId: "hone/retired-rule",
        file: "kept.ts",
        line: 1,
        text: "// eslint-disable-next-line hone/retired-rule",
        replacedBy: ["hone/authored-class-or-this#class-keyword"],
      },
    ]);
    expect(readReplacedRuleId.mock.calls).toEqual([
      [
        {
          ruleSet: TOOL_RULE_SET,
          check: "authored-class-or-this#class-keyword",
          rule: "no-class-authoring",
        },
      ],
    ]);
  });

  it("gives back unchanged the tool failure the governance lint meets", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const paths = { kept: built.value };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "ESLint crashed linting kept.ts" },
      },
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      governance: { lintFiles },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: { kind: "unconverted", text: "ESLint crashed linting kept.ts" },
        },
      ],
    });
  });

  it.each([
    {
      failure: {
        kind: "plugin-conflict",
        detail: { kind: "parser-text", parser: "eslint", text: 'Cannot redefine plugin "hone"' },
      },
    },
    {
      failure: {
        kind: "runner-invalid-output",
        detail: { kind: "case-without-one-verdict", check: "loops#counted", caseName: "class" },
      },
    },
  ] as const)(
    "gives back unchanged the $failure.kind the query meets, and lints nothing",
    async ({ failure }) => {
      const projectionFiles = createEslintProjectionFiles();
      const { configuration: checksProjection, declaration: checksDeclaration } =
        projectionFiles.checks.mjs;
      const built = createRepoPath("kept.ts");
      assert(built.outcome === "ok");
      const paths = { checksProjection, checksDeclaration, kept: built.value };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const governance = lintingNothing();
      const lintFiles = vi.mocked(governance.lintFiles);
      const query = createQueryReading([
        [
          paths.kept,
          { configFile: { kind: "none" }, setting: { outcome: "failed", error: failure } },
        ],
      ]);

      const outcome = await createQueryRunner({
        projectionFiles,
        readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
        fileText: createDefaultFileTextPort({}),
        query,
        governance,
      }).run({
        ...createClassCheckRequest(paths),
        judged: [
          { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] },
        ],
      });

      expect(outcome).toEqual({ outcome: "failed", error: [failure] });
      expect(lintFiles).not.toHaveBeenCalled();
    },
  );

  it("builds Hone's plugin from Hone's own checks only, leaving a team rule set's check out", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const teamCheck: EngineCheck = {
      ...CLASS_KEYWORD_CHECK,
      symptom: { ruleSet: { name: acmeRuleSet.value }, name: "team-only", title: "Team only" },
    };

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      checks: [CLASS_KEYWORD_CHECK, teamCheck],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, projection: "current", slices: [] },
    });
  });

  it("reports the projection out of date, and lints nothing, when it differs from what project would write and the team's config leaves the check's rule out of a checked file", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      readings: [[paths.kept, CLASS_RULE_ABSENT]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "out-of-date",
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
      linted: [],
    });
  });

  it("reports the projection not included, and lints nothing, when the team's config leaves the check's rule out of a checked file", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.kept, CLASS_RULE_ABSENT]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "not-included",
          cause: {
            kind: "eslint-rule-unconfigured",
            ruleId: "hone/authored-class-or-this#class-keyword",
          },
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
      linted: [],
    });
  });

  it("names the left-over files, not the projection not included, when the team's config leaves the rule out while the other kind's files remain", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const outcome = await createProjectionReadingRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.kept, CLASS_RULE_ABSENT]],
      governance: lintingNothing(),
      fileText: {
        ...createDefaultFileTextPort({}),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "mjs",
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [
          { file: "hone.eslint.ts", state: "left-over" },
          { file: "hone.eslint.checks.ts", state: "left-over" },
        ],
      },
    });
  });

  it("reports no nested projection reach when ESLint uses the repository root config", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      nestedSource: "vendor/lib/src/a.ts",
      nestedSettings: "vendor/lib/hone.config.json",
      nestedEslint: "vendor/lib/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, nestedSource, nestedSettings, nestedEslint } = built;
    const paths = { kept, nestedSource, nestedSettings, nestedEslint };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createDefaultFileTextPort({});

    const outcome = await createProjectionReadingRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.nestedSource, CLASS_RULE_ON]],
      governance: lintingNothing(),
      fileText: {
        ...fileText,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
    }).run({
      ...createClassCheckRequest(paths),
      judged: [
        { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.nestedSource] },
      ],
      declaredConfigLookup: "repository-root",
      projectionKind: "mjs",
      trackedPaths: [paths.nestedSettings, paths.nestedEslint, paths.nestedSource],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [
          { file: "hone.eslint.ts", state: "left-over" },
          { file: "hone.eslint.checks.ts", state: "left-over" },
        ],
      },
    });
  });

  it("fails naming the root projection file it cannot read and lints nothing", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const readAt = vi.fn<ProjectionFiles["readAt"]>().mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: projectionFiles.checks.mjs.configuration,
        detail: "EACCES",
      },
    });

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt,
      readings: [[built.value, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createClassCheckRequest({ kept: built.value }),
      judged: [
        { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [built.value] },
      ],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "failed",
        error: [{ kind: "file-unreadable", file: "hone.eslint.mjs", detail: "EACCES" }],
      },
      linted: [],
    });
  });
});

const ROOT_DECLARATION = { kind: "write", file: "hone.eslint.d.mts", text: DECLARATION_TEXT };

const CHECKS_MODULE = { kind: "write", file: "hone.eslint.checks.mjs", text: CHECKS_MODULE_TEXT };

const PACKAGE_CHECKS_MODULE_TEXT =
  'import hone from "../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts", "packages/web/hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];\n';

const PACKAGE_CHECKS_MODULE = {
  kind: "write",
  file: "hone.eslint.checks.mjs",
  text: PACKAGE_CHECKS_MODULE_TEXT,
};

const CHECKS_DECLARATION = {
  kind: "write",
  file: "hone.eslint.checks.d.mts",
  text: DECLARATION_TEXT,
};

const PACKAGE_DECLARATION = {
  kind: "write",
  file: "packages/web/hone.eslint.d.mts",
  text: DECLARATION_TEXT,
};

const PACKAGE_PROJECTION_TEXT =
  'import checks from "../../hone.eslint.checks.mjs";\nexport default [...checks];\n';

const PACKAGE_PROJECTION_PRESENT: CurrentProjection = {
  presence: "present",
  text: PACKAGE_PROJECTION_TEXT,
};

const createPackageConfigRequest = (paths: {
  readonly kept: RepoPath;
  readonly webConfig: RepoPath;
}) => ({
  ...createClassCheckRequest(paths),
  trackedPaths: [paths.kept, paths.webConfig],
});

const PACKAGE_CHECKS_MODULE_PRESENT: CurrentProjection = {
  presence: "present",
  text: PACKAGE_CHECKS_MODULE_TEXT,
};

const SLICE_READS_AS_PROJECT_WRITES = {
  checks: PACKAGE_CHECKS_MODULE_PRESENT,
  rootDeclaration: DECLARATION_PRESENT,
  checksDeclaration: DECLARATION_PRESENT,
  packageDeclaration: DECLARATION_PRESENT,
};

const createSliceReads = (reads: {
  readonly root: CurrentProjection;
  readonly checks: CurrentProjection;
  readonly web: CurrentProjection;
  readonly rootDeclaration: CurrentProjection;
  readonly checksDeclaration: CurrentProjection;
  readonly packageDeclaration: CurrentProjection;
}) =>
  vi
    .fn<ProjectionFiles["readAt"]>()
    .mockReturnValueOnce({ outcome: "ok", value: reads.root })
    .mockReturnValueOnce({ outcome: "ok", value: reads.checks })
    .mockReturnValueOnce({ outcome: "ok", value: reads.web })
    .mockReturnValueOnce({ outcome: "ok", value: reads.rootDeclaration })
    .mockReturnValueOnce({ outcome: "ok", value: reads.checksDeclaration })
    .mockReturnValueOnce({ outcome: "ok", value: reads.packageDeclaration });

const createCurrentSliceReads = () =>
  createSliceReads({
    ...SLICE_READS_AS_PROJECT_WRITES,
    root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
    web: PACKAGE_PROJECTION_PRESENT,
  });

const runOverSlices = (request: {
  readonly paths: { readonly kept: RepoPath; readonly webConfig: RepoPath };
  readonly root: CurrentProjection;
  readonly web: CurrentProjection;
  readonly edition: Edition;
  readonly projectionFiles: EslintProjectionFiles;
}) =>
  createProjectionRunner({
    projectionFiles: request.projectionFiles,
    readAt: createSliceReads({ ...SLICE_READS_AS_PROJECT_WRITES, ...request }),
    readings: [[request.paths.kept, CLASS_RULE_ON]],
    governance: lintingNothing(),
  }).run({
    ...createPackageConfigRequest(request.paths),
    judged: [
      { binding: { ...CLASS_BINDING, edition: request.edition }, files: [request.paths.kept] },
    ],
  });

describe("createRequestChecksRunner, over a repository holding a package eslint.config.*", () => {
  it("reports the projection current, and no slice problem, when the root file and the package's file both hold what project writes", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const slicedRun = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PACKAGE_PROJECTION_PRESENT,
    });

    expect(slicedRun).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [],
      },
    });
  });

  it("names the package's file out of date, beside a current root file, when only the package's file differs", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const slicedRun = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PROJECTION_THAT_DIFFERS,
    });

    expect(slicedRun).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [{ file: paths.packageSlice, state: "out-of-date" }],
      },
    });
  });

  it("names the package's file out of date, not the projection not included, and lints nothing, when only the package's file differs and the team's config leaves the rule out of a checked file", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createSliceReads({
        ...SLICE_READS_AS_PROJECT_WRITES,
        root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
        web: PROJECTION_THAT_DIFFERS,
      }),
      readings: [[paths.kept, CLASS_RULE_ABSENT]],
      governance,
    }).run({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.packageSlice, state: "out-of-date" }],
        },
      },
      linted: [],
    });
  });

  it("names the package's file missing, beside an out-of-date root file, when the package's file is not written and the root file differs", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const slicedRun = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_THAT_DIFFERS,
      web: PROJECTION_NOT_WRITTEN,
    });

    expect(slicedRun).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.mjs",
        slices: [{ file: paths.packageSlice, state: "missing" }],
      },
    });
  });

  it("reports the root file out of date, and no slice problem, when the root file differs and the package's file is current", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const slicedRun = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_THAT_DIFFERS,
      web: PACKAGE_PROJECTION_PRESENT,
    });

    expect(slicedRun).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.mjs",
        slices: [],
      },
    });
  });

  it("reports the root file missing, and the package's file current, when only the root file is not written", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const slicedRun = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_NOT_WRITTEN,
      web: PACKAGE_PROJECTION_PRESENT,
    });

    expect(slicedRun).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "missing",
        projectionFile: "hone.eslint.mjs",
        slices: [],
      },
    });
  });

  it("names the root declaration missing, and lints nothing, when only hone.eslint.d.mts is not written", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { declaration: checksDeclaration } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { checksDeclaration, kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const readAt = createSliceReads({
      ...SLICE_READS_AS_PROJECT_WRITES,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PACKAGE_PROJECTION_PRESENT,
      rootDeclaration: PROJECTION_NOT_WRITTEN,
    });

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt,
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.checksDeclaration, state: "missing" }],
        },
      },
      linted: [],
    });
  });

  it("names a package's declaration out of date, and still lints the files, when it differs from what project writes", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageDeclaration: "packages/web/hone.eslint.d.mts",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageDeclaration } = built;
    const paths = { kept, packageDeclaration, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const readAt = createSliceReads({
      ...SLICE_READS_AS_PROJECT_WRITES,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PACKAGE_PROJECTION_PRESENT,
      packageDeclaration: { presence: "present", text: `${DECLARATION_TEXT}\n` },
    });

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt,
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.packageDeclaration, state: "out-of-date" }],
        },
      },
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("queries and lints every file it is given, whatever its name", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      walkerProjection: "hone.walker.mts",
      strayDeclaration: "src/hone.eslint.d.mts",
      oldDeclaration: "packages/old/hone.eslint.d.mts",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const authored = [kept, built.walkerProjection, built.strayDeclaration, built.oldDeclaration];
    const governance = lintingNothing();
    const query = createQueryReading([
      [kept, CLASS_RULE_ON],
      [built.walkerProjection, CLASS_RULE_ON],
      [built.strayDeclaration, CLASS_RULE_ON],
      [built.oldDeclaration, CLASS_RULE_ON],
    ]);
    const projecting = createQueryRunner({
      projectionFiles,
      readAt: createCurrentSliceReads(),
      fileText: createDefaultFileTextPort({}),
      query,
      governance,
    });

    const outcome = await projecting.run({
      ...createPackageConfigRequest({ kept, webConfig }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: authored }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: { outcome: "ok", value: { ...NOTHING_FOUND, projection: "current", slices: [] } },
      linted: [[{ files: authored }]],
    });
    expect(query.read).toHaveBeenCalledWith({
      files: authored,
      ruleIds: ["hone/authored-class-or-this#class-keyword"],
    });
  });

  it("reads the root file, the checks file, the package's file and each declaration by name", async () => {
    const built = { kept: "kept.ts", webConfig: "packages/web/eslint.config.mjs" } as const;
    assert(areRepoPaths(built));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readAt = createCurrentSliceReads();

    const outcome = await createProjectionRunner({
      projectionFiles: createEslintProjectionFiles(),
      readAt,
      readings: [[built.kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
    }).run({
      ...createPackageConfigRequest(built),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [built.kept] }],
    });
    const read = readAt.mock.calls;

    expect({ outcome, read }).toEqual({
      outcome: { outcome: "ok", value: { ...NOTHING_FOUND, projection: "current", slices: [] } },
      read: [
        [{ file: "hone.eslint.mjs" }],
        [{ file: "hone.eslint.checks.mjs" }],
        [{ file: "packages/web/hone.eslint.mjs" }],
        [{ file: "hone.eslint.d.mts" }],
        [{ file: "hone.eslint.checks.d.mts" }],
        [{ file: "packages/web/hone.eslint.d.mts" }],
      ],
    });
  });

  it("names a declaration it compares out of date when it was altered, and lints it when it is given as an input", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { declaration: checksDeclaration } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { checksDeclaration, kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const readAt = createSliceReads({
      ...SLICE_READS_AS_PROJECT_WRITES,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PACKAGE_PROJECTION_PRESENT,
      rootDeclaration: { presence: "present", text: "export default [];" },
    });
    const projecting = createProjectionRunner({
      projectionFiles,
      readAt,
      readings: [[paths.checksDeclaration, CLASS_RULE_ON]],
      governance,
    });

    const outcome = await projecting.run({
      ...createPackageConfigRequest(paths),
      judged: [
        {
          binding: { ...CLASS_BINDING, edition: firstEdition.value },
          files: [paths.checksDeclaration],
        },
      ],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.checksDeclaration, state: "out-of-date" }],
        },
      },
      linted: [[{ files: [paths.checksDeclaration] }]],
    });
  });

  it("reports the projection current when it is given no file to check", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const projecting = createProjectionRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [],
      governance,
    });

    const outcome = await projecting.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [] }],
      trackedPaths: [],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [],
        },
      },
      linted: [[{ files: [] }]],
    });
  });

  it("lints nothing when a package's file is not written, and names it", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createSliceReads({
        ...SLICE_READS_AS_PROJECT_WRITES,
        root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
        web: PROJECTION_NOT_WRITTEN,
      }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.packageSlice, state: "missing" }],
        },
      },
      linted: [],
    });
  });

  it("still lints the files when a package's file is out of date, and names it", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createSliceReads({
        ...SLICE_READS_AS_PROJECT_WRITES,
        root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
        web: PROJECTION_THAT_DIFFERS,
      }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [{ file: paths.packageSlice, state: "out-of-date" }],
        },
      },
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("names a declared folder's file missing, and unconfigured, when it holds no eslint.config.* on disk and its file is not written", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webFolder: "packages/web",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webFolder, packageSlice } = built;
    const paths = { kept, packageSlice, webFolder };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const request = {
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigRoots: [paths.webFolder],
    };

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createSliceReads({
        ...SLICE_READS_AS_PROJECT_WRITES,
        root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
        web: PROJECTION_NOT_WRITTEN,
      }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
    }).run(request);

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [
          { file: paths.packageSlice, state: "missing" },
          {
            file: paths.packageSlice,
            state: "unconfigured",
            cause: { kind: "eslint-config-absent" },
          },
        ],
      },
    });
  });

  it("names a declared folder's file unconfigured, and still lints, when the file is written but the folder holds no eslint.config.* on disk", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webFolder: "packages/web",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const paths = { ...built };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const request = {
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigRoots: [paths.webFolder],
    };

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt: createCurrentSliceReads(),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run(request);
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "current",
          slices: [
            {
              file: paths.packageSlice,
              state: "unconfigured",
              cause: { kind: "eslint-config-absent" },
            },
          ],
        },
      },
      linted: [[{ files: ["kept.ts"] }]],
    });
  });

  it("names no declared folder unconfigured when it holds an eslint.config.* on disk, whatever the lookup", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webFolder: "packages/web",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webFolder } = built;
    const paths = { kept, webFolder };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const present = {
      ...createDefaultFileTextPort({}),
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("absent")
        .mockReturnValue("present"),
    };
    const request = {
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigRoots: [paths.webFolder],
    };

    const outcome = await createProjectionReadingRunner({
      projectionFiles,
      readAt: createCurrentSliceReads(),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
      fileText: present,
    }).run(request);

    expect(outcome).toEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, projection: "current", slices: [] },
    });
  });

  it("names a folder unconfigured only when it is declared, not when a tracked eslint.config.* is merely absent from disk", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const outcome = await runOverSlices({
      projectionFiles,
      paths,
      edition: firstEdition.value,
      root: PROJECTION_WRITTEN_AS_PROJECT_WOULD,
      web: PACKAGE_PROJECTION_PRESENT,
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [],
      },
    });
  });

  it("reads the installed ESLint version once for the whole run, not once for its slices and again for its query", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createDefaultFileTextPort({});
    const declaring = { ...fileText };
    const detecting = { ...fileText };
    const declaringRead = vi.spyOn(declaring, "read");
    const detectingRead = vi.spyOn(detecting, "read");
    const installedEslintPackageJson = path.join({
      segments: [SCRATCH_REPO_ROOT, "node_modules", "eslint", "package.json"],
    });
    const classPieceJson = path.join({
      segments: [
        REAL_INSTALL_ROOT,
        "src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/piece.json",
      ],
    });
    const stubs = {
      projectionFiles,
      readings: [[kept, CLASS_RULE_ON]] as const,
      governance: lintingNothing(),
    };

    await createProjectionReadingRunner({
      ...stubs,
      readAt: createCurrentSliceReads(),
      fileText: declaring,
    }).run({
      ...createPackageConfigRequest({ kept, webConfig }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
      declaredConfigLookup: "nearest-to-file",
    });
    await createProjectionReadingRunner({
      ...stubs,
      readAt: createCurrentSliceReads(),
      fileText: detecting,
    }).run({
      ...createPackageConfigRequest({ kept, webConfig }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
      declaredConfigLookup: undefined,
    });

    const declared = declaringRead.mock.calls;
    const detected = detectingRead.mock.calls;
    expect({ declared, detected }).toEqual({
      declared: [[{ path: classPieceJson }]],
      detected: [[{ path: installedEslintPackageJson }], [{ path: classPieceJson }]],
    });
  });

  it("fails naming a tracked package.json it cannot read while choosing the config lookup", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      webManifest: "packages/web/package.json",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, webManifest } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createDefaultFileTextPort({});
    vi.spyOn(fileText, "read")
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/packages/web/package.json", detail: "EACCES" },
      });
    const runner = createProjectionReadingRunner({
      projectionFiles,
      readAt: createCurrentSliceReads(),
      readings: [[kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
      fileText,
    });

    const outcome = await runner.run({
      ...createPackageConfigRequest({ kept, webConfig }),
      trackedPaths: [kept, webConfig, webManifest],
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
      declaredConfigLookup: undefined,
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: [{ kind: "file-unreadable", file: "packages/web/package.json", detail: "EACCES" }],
    });
  });
});

const createProjectingRunner = (request: {
  readonly projectionFiles: EslintProjectionFiles;
  readonly fileText?: FileTextPort;
}) => {
  const { fileText = createDefaultFileTextPort({}), projectionFiles } = request;
  const realModules = createDefaultModuleLoaderPort({});
  const repositoryAt = vi.fn<ChecksRunnerPorts["repositoryAt"]>();
  const runnerOver = createRequestChecksRunner({
    projectionFiles,
    ports: {
      readReplacedRuleId: vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined),
      repositoryAt,
      coreInstall: vi
        .fn<ChecksRunnerPorts["coreInstall"]>()
        .mockReturnValue({ outcome: "ok", value: { form: "source" } }),
      modules: realModules,
      path,
      eslint,
    },
    platform: {
      fileText,
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: realModules,
      path,
      eslint,
      moduleExtension: ".ts",
    },
  });
  return { runnerOver, repositoryAt };
};

const createRepositoryRunner = (request: {
  readonly projectionFiles: EslintProjectionFiles;
  readonly repository: ChecksRepository;
  readonly eslint: EslintPort;
  readonly modules: ModuleLoaderPort;
}) =>
  createRequestChecksRunner({
    projectionFiles: request.projectionFiles,
    ports: {
      readReplacedRuleId: vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined),
      repositoryAt: () => request.repository,
      coreInstall: () => ({ outcome: "ok", value: { form: "source" } }),
      modules: request.modules,
      path,
      eslint: request.eslint,
    },
    platform: {
      fileText: createDefaultFileTextPort({}),
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: request.modules,
      path,
      eslint: request.eslint,
      moduleExtension: ".ts",
    },
  });

const READING_NO_SOURCE: ReusedRulePort = {
  read: (request) => ({ outcome: "failed", error: { kind: "source-unread", ...request } }),
};

const NAMING_RULE_ON = createCheckedReading([
  { ruleId: "hone/name-off-its-casing#naming-convention", state: CONFIGURED_ON },
]);

const createSourceRecordingRunner = (request: {
  readonly projectionFiles: EslintProjectionFiles;
  readonly kept: RepoPath;
  readonly reusedRules: ReusedRulePort;
}) => {
  const paths = { kept: request.kept };
  const readSources = vi
    .fn<ReusedRuleSourcesPort["read"]>()
    .mockResolvedValue({ outcome: "ok", value: request.reusedRules });
  const runner = createRepositoryRunner({
    projectionFiles: request.projectionFiles,
    repository: createRepositoryHolding({
      readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
    }),
    eslint: {
      ...eslint,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read: readSources,
      },
      createQueryInstance: vi
        .fn<EslintPort["createQueryInstance"]>()
        .mockReturnValue(createQueryReading([[paths.kept, NAMING_RULE_ON]])),
      createGovernanceInstance: vi
        .fn<EslintPort["createGovernanceInstance"]>()
        .mockReturnValue(lintingNothing()),
    },
    modules: createDefaultModuleLoaderPort({}),
  });
  return { runner, readSources, paths };
};

const fileTextWithPresence = (paths: ReadonlyMap<string, "present" | "absent">): FileTextPort => {
  const fileText = createDefaultFileTextPort({});
  const exists: FileTextPort["exists"] = (entry) => {
    const { selected = fileText.exists(entry) } = { selected: paths.get(entry.path) };
    return selected;
  };
  return { ...fileText, exists };
};

describe("createRequestChecksRunner, removing alternate projection files", () => {
  it("returns removal entries only for existing alternate files in the selected config roots", async () => {
    const built = { kept: "kept.ts", webConfig: "packages/web/eslint.config.mjs" } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { runnerOver } = createProjectingRunner({
      projectionFiles,
      fileText: fileTextWithPresence(
        new Map([
          [path.join({ segments: [SCRATCH_REPO_ROOT, "hone.eslint.mjs"] }), "present"],
          [path.join({ segments: [SCRATCH_REPO_ROOT, "hone.eslint.checks.mjs"] }), "present"],
          [
            path.join({ segments: [SCRATCH_REPO_ROOT, "packages/web/hone.eslint.d.mts"] }),
            "present",
          ],
        ]),
      ),
    });

    const outcome = await runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      projectionKind: "ts",
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: "hone.eslint.ts", text: expect.any(String) },
        { kind: "write", file: "hone.eslint.checks.ts", text: expect.any(String) },
        { kind: "write", file: "packages/web/hone.eslint.ts", text: expect.any(String) },
        { kind: "remove", file: "hone.eslint.mjs" },
        { kind: "remove", file: "hone.eslint.checks.mjs" },
        { kind: "remove", file: "packages/web/hone.eslint.d.mts" },
      ],
    });
  });

  it("reports obsolete projection files, the checks file among them, even without them in the run request", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const runner = createProjectionReadingRunner({
      projectionFiles,
      readAt: createRootReads({ current: PROJECTION_WRITTEN_AS_PROJECT_WOULD }),
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance: lintingNothing(),
      fileText: fileTextWithPresence(
        new Map([
          [path.join({ segments: [SCRATCH_REPO_ROOT, "hone.eslint.ts"] }), "present"],
          [path.join({ segments: [SCRATCH_REPO_ROOT, "hone.eslint.checks.ts"] }), "present"],
        ]),
      ),
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        projection: "current",
        slices: [
          { file: "hone.eslint.ts", state: "left-over" },
          { file: "hone.eslint.checks.ts", state: "left-over" },
        ],
        ...NOTHING_FOUND,
      },
    });
  });
});

describe("createRequestChecksRunner, projecting across Windows drives", () => {
  it("is tool-failed, naming the repository, when Hone is installed on another drive", async () => {
    const roots = { repoRoot: "C:\\repo", installRoot: "D:\\hone" } as const;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const runner = createRequestChecksRunner({
      projectionFiles: createEslintProjectionFiles(),
      ports: {
        ...RUNNER_REQUEST.ports,
        coreInstall: vi
          .fn<ChecksRunnerPorts["coreInstall"]>()
          .mockReturnValue({ outcome: "ok", value: { form: "source" } }),
        path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      },
      platform: RUNNER_REQUEST.platform,
    });

    const projected = await runner.project({
      ...createClassCheckRequest({ kept: kept.value }),
      repoRoot,
      installRoot,
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept.value] }],
    });

    expect(projected).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: { kind: "hone-plugin-unimportable", importingDirectory: "C:\\repo" },
        },
      ],
    });
  });

  it("is tool-failed, naming the plugin's namespace and module, when a team's piece is on another drive", async () => {
    const roots = { repoRoot: "C:\\repo", installRoot: "C:\\repo\\hone" } as const;
    assert(areAbsolutePaths(roots));
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const runner = createRequestChecksRunner({
      projectionFiles: createEslintProjectionFiles(),
      ports: {
        ...RUNNER_REQUEST.ports,
        coreInstall: vi
          .fn<ChecksRunnerPorts["coreInstall"]>()
          .mockReturnValue({ outcome: "ok", value: { form: "source" } }),
        path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      },
      platform: RUNNER_REQUEST.platform,
    });

    const projected = await runner.project({
      ...createClassCheckRequest({ kept: kept.value }),
      ...roots,
      checks: [
        {
          name: "parameter",
          symptom: { ruleSet: { name: teamRuleSet.value }, name: "rebinding", title: "Rebinding" },
          engines: [{ name: "eslint" }],
        },
      ],
      judged: [
        {
          binding: {
            ...CLASS_BINDING,
            address: "rebinding#parameter",
            ruleSet: { name: teamRuleSet.value },
            anchor: { kind: "file" },
            pieceRoot: "E:\\pieces\\rebinding",
            settings: {
              pluginNamespace: "team",
              pluginModule: "rebinding.ts",
              rule: "no-rebinding",
            },
            edition: editionSchema.parse("1"),
          },
          files: [kept.value],
        },
      ],
    });

    expect(projected).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: {
            kind: "plugin-source-unimportable",
            namespace: "team",
            source: "E:\\pieces\\rebinding\\rebinding.ts",
            importingDirectory: "C:\\repo",
          },
        },
      ],
    });
  });
});

describe("createRequestChecksRunner, giving the projection as project", () => {
  it.each([{ entry: "project" }, { entry: "run" }] as const)(
    "fails to $entry when two checks enable the same plugin rule",
    async ({ entry }) => {
      const projectionFiles = createEslintProjectionFiles();
      const kept = createRepoPath("kept.ts");
      assert(kept.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const teamRuleSet = createRuleSetName("team");
      assert(teamRuleSet.outcome === "ok");
      const teamSymptom = {
        ruleSet: { name: teamRuleSet.value },
        name: "rebinding",
        title: "Rebinding",
      };
      const teamBinding = {
        ruleSet: { name: teamRuleSet.value },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        anchor: { kind: "file" },
        pieceRoot: "/repo/team",
        settings: { pluginNamespace: "team", reuses: "eslint", rule: "no-param-reassign" },
        settingValues: {},
        edition: firstEdition.value,
      } as const;

      const { runnerOver } = createProjectingRunner({ projectionFiles });

      const projected = await runnerOver[entry]({
        ...createClassCheckRequest({ kept: kept.value }),
        checks: [
          { name: "parameter", symptom: teamSymptom, engines: [{ name: "eslint" }] },
          { name: "argument", symptom: teamSymptom, engines: [{ name: "eslint" }] },
        ],
        judged: [
          { binding: { ...teamBinding, address: "rebinding#parameter" }, files: [kept.value] },
          { binding: { ...teamBinding, address: "rebinding#argument" }, files: [kept.value] },
        ],
      });

      expect(projected).toEqual({
        outcome: "failed",
        error: [
          {
            kind: "tool-failed",
            detail: { kind: "rule-enabled-twice", namespace: "team", rule: "no-param-reassign" },
          },
        ],
      });
    },
  );

  it("fails to project naming a tracked package.json it cannot read while choosing the config lookup", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", webManifest: "packages/web/package.json" } as const;
    assert(areRepoPaths(built));
    const { kept, webManifest } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createDefaultFileTextPort({});
    vi.spyOn(fileText, "read")
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/packages/web/package.json", detail: "EACCES" },
      });
    const { runnerOver } = createProjectingRunner({ projectionFiles, fileText });

    const projected = await runnerOver.project({
      ...createClassCheckRequest({ kept }),
      trackedPaths: [kept, webManifest],
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
      declaredConfigLookup: undefined,
    });

    expect(projected).toEqual({
      outcome: "failed",
      error: [{ kind: "file-unreadable", file: "packages/web/package.json", detail: "EACCES" }],
    });
  });

  it("gives exactly the text a run compares against, for hone.eslint.mjs, and touches no repository", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { checksProjection, kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver, repositoryAt } = createProjectingRunner({
      projectionFiles,
    });

    const projected = await runnerOver.project({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect({ projected, touched: repositoryAt.mock.calls }).toEqual({
      projected: {
        outcome: "ok",
        value: [
          { kind: "write", file: paths.checksProjection, text: CURRENT_PROJECTION_TEXT },
          CHECKS_MODULE,
          ROOT_DECLARATION,
          CHECKS_DECLARATION,
        ],
      },
      touched: [],
    });
  });

  it("writes a scoped check's block from the run's test files, so a change to them makes the committed projection differ", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      checksProjection: "hone.eslint.mjs",
      kept: "kept.ts",
    } as const;
    assert(areRepoPaths(built));
    const { checksProjection, kept } = built;
    const paths = { checksProjection, kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver } = createProjectingRunner({ projectionFiles });

    const projected = await runnerOver.project({
      ...createClassCheckRequest(paths),
      testFiles: { suffixes: ["test"], folders: ["__tests__"], integrationSuffixes: [] },
      judged: [
        {
          binding: { ...CLASS_BINDING, edition: firstEdition.value, scope: "tests" },
          files: [paths.kept],
        },
      ],
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: paths.checksProjection,
          text: 'import checks from "./hone.eslint.checks.mjs";\nexport default [...checks,\n{\n  name: "hone/checks/tests",\n  files: [\n    "**/__tests__/**/*.{ts,tsx}",\n    "**/*.test.{ts,tsx}",\n  ],\n  ignores: [\n    "**/*.d.ts",\n    "**/*.d.mts",\n    "**/*.d.cts",\n    "**/node_modules/**",\n    "**/dist/**",\n    "**/build/**",\n    "**/coverage/**",\n    "**/.git/**",\n    "vendor/**",\n    "hone.eslint.d.mts",\n    "hone.eslint.checks.d.mts",\n  ],\n  rules: {\n    "hone/authored-class-or-this#class-keyword": "error",\n  },\n}];\n',
        },
        {
          kind: "write",
          file: "hone.eslint.checks.mjs",
          text: 'import hone from "../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n',
        },
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
      ],
    });
  });

  it("gives the same files when it projects again over a tree that holds what it projected", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection, declaration: checksDeclaration } =
      projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
      packageDeclaration: "packages/web/hone.eslint.d.mts",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice, packageDeclaration } = built;
    const paths = {
      checksProjection,
      checksDeclaration,
      kept,
      packageSlice,
      packageDeclaration,
      webConfig,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver } = createProjectingRunner({ projectionFiles });
    const first = await runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    const second = await runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      trackedPaths: [
        paths.kept,
        paths.webConfig,
        paths.checksProjection,
        paths.packageSlice,
        paths.checksDeclaration,
        paths.packageDeclaration,
      ],
    });

    expect(second).toEqual(first);
  });

  it("gives the answered files as off blocks, so records change the projection", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { checksProjection, kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver } = createProjectingRunner({ projectionFiles });
    const answered = [{ ...CLASS_KEYWORD_ANSWER, file: paths.kept }];

    const projection = await runnerOver.project({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      answered,
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: paths.checksProjection,
          text: createChecksProjectionText({
            kind: "mjs",
            checksImport: "./hone.eslint.checks.mjs",
            ...ROOT_SLICE,
            checks: [CLASS_PROJECTED],
            answered,
          }),
        },
        CHECKS_MODULE,
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
      ],
    });
  });

  it("gives a file beside each package eslint.config.*, importing the plugin from its own folder, and the declaration of each file's type", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, packageSlice } = built;
    const paths = { checksProjection, kept, packageSlice, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: paths.checksProjection, text: CURRENT_PROJECTION_TEXT },
        PACKAGE_CHECKS_MODULE,
        { kind: "write", file: paths.packageSlice, text: PACKAGE_PROJECTION_TEXT },
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
        PACKAGE_DECLARATION,
      ],
    });
  });

  it("gives each package's file only the answers under that package, relative to it, and the root file all of them", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webSource: "packages/web/src/a.ts",
      webConfig: "packages/web/eslint.config.mjs",
      sourceA: "src/a.ts",
      packageSlice: "packages/web/hone.eslint.mjs",
      webFolder: "packages/web",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webSource, webConfig, sourceA, packageSlice, webFolder } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const answered = [
      { ...CLASS_KEYWORD_ANSWER, file: kept },
      { ...CLASS_KEYWORD_ANSWER, file: webSource },
    ];
    const rooted = [{ ...CLASS_KEYWORD_ANSWER, file: sourceA }];

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createPackageConfigRequest({ kept, webConfig }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept] }],
      answered,
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: checksProjection,
          text: createChecksProjectionText({
            kind: "mjs",
            checksImport: "./hone.eslint.checks.mjs",
            ...ROOT_SLICE,
            checks: [CLASS_PROJECTED],
            answered,
          }),
        },
        PACKAGE_CHECKS_MODULE,
        {
          kind: "write",
          file: packageSlice,
          text: createChecksProjectionText({
            kind: "mjs",
            checksImport: "../../hone.eslint.checks.mjs",
            ...ROOT_SLICE,
            sliceDirectory: webFolder,
            checks: [CLASS_PROJECTED],
            answered: rooted,
          }),
        },
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
        PACKAGE_DECLARATION,
      ],
    });
  });

  it("gives only the root file for a package config under a repository-root lookup", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = { kept: "kept.ts", webConfig: "packages/web/eslint.config.mjs" } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const paths = { checksProjection, kept, webConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigLookup: "repository-root",
      projectionKind: "mjs",
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: paths.checksProjection, text: CURRENT_PROJECTION_TEXT },
        CHECKS_MODULE,
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
      ],
    });
  });

  it("gives a team namespace drawn from two modules, in the checks file, the namespace plugin created from the rules of both", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { checks: checksProjection } = projectionFiles.checks.mjs;
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { checksProjection, kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const acme = { name: acmeRuleSet.value };
    const teamBinding = (check: string): NamedEslintRunRequest["judged"][number]["binding"] => ({
      address: `team-only#${check}`,
      ruleSet: acme,
      engine: "eslint",
      checkOptions: { kind: "piece" },
      pieceRoot: `${SCRATCH_REPO_ROOT}/rules/${check}`,
      settings: { pluginNamespace: "acme", pluginModule: `${check}.ts`, rule: `no-${check}` },
      anchor: { kind: "file" },
      settingValues: {},
      edition: firstEdition.value,
    });
    const teamCheck = (check: string): EngineCheck => ({
      name: check,
      symptom: { ruleSet: acme, name: "team-only", title: "Team only" },
      engines: [{ name: "eslint" }],
    });
    const request: NamedEslintRunRequest = {
      ...createClassCheckRequest(paths),
      checks: [teamCheck("first"), teamCheck("second")],
      judged: [
        { binding: teamBinding("first"), files: [paths.kept] },
        { binding: teamBinding("second"), files: [paths.kept] },
      ],
    };

    const outcome = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project(request);

    assert(outcome.outcome === "ok");

    expect(outcome.value[1]).toEqual({
      kind: "write",
      file: paths.checksProjection,
      text: 'import hone from "../../src/eslint-plugin.ts";\nimport plugin0_create from "../../src/namespace-plugin.ts";\nimport plugin0_0 from "./rules/first/first.ts";\nimport plugin0_1 from "./rules/second/second.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone, "acme": plugin0_create({ namespace: \"acme\", plugins: [plugin0_0, plugin0_1], selected: {\"no-first\":0,\"no-second\":1} }) }, rules: { "acme/no-first": "error", "acme/no-second": "error" } }];\n',
    });
  });

  it("gives no files when no check runs on ESLint", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT } as const;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const built = createRepoPath("src/a.ts");
    assert(built.outcome === "ok");
    const sourceA = built.value;

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...REQUEST,
      repoRoot,
      installRoot,
      trackedPaths: [sourceA],
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it("gives a file in a declared folder that holds no eslint.config.*, beside the root file", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webFolder: "packages/web",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webFolder, packageSlice } = built;
    const paths = { checksProjection, kept, packageSlice, webFolder };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigRoots: [paths.webFolder],
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: paths.checksProjection, text: CURRENT_PROJECTION_TEXT },
        PACKAGE_CHECKS_MODULE,
        { kind: "write", file: paths.packageSlice, text: PACKAGE_PROJECTION_TEXT },
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
        PACKAGE_DECLARATION,
      ],
    });
  });

  it("gives one file for a folder that is both declared and holds an eslint.config.*", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const { configuration: checksProjection } = projectionFiles.checks.mjs;
    const built = {
      kept: "kept.ts",
      webConfig: "packages/web/eslint.config.mjs",
      webFolder: "packages/web",
      packageSlice: "packages/web/hone.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig, webFolder, packageSlice } = built;
    const paths = { checksProjection, kept, packageSlice, webConfig, webFolder };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projection = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createPackageConfigRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
      declaredConfigRoots: [paths.webFolder],
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: paths.checksProjection, text: CURRENT_PROJECTION_TEXT },
        PACKAGE_CHECKS_MODULE,
        { kind: "write", file: paths.packageSlice, text: PACKAGE_PROJECTION_TEXT },
        ROOT_DECLARATION,
        CHECKS_DECLARATION,
        PACKAGE_DECLARATION,
      ],
    });
  });

  it("gives the text a run then reports as current, so the two read one source", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();
    const projected = await createProjectingRunner({
      projectionFiles,
    }).runnerOver.project({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });
    assert(projected.outcome === "ok", "the projection is given");
    const [file, checks, declaration, checksDeclaration] = projected.value;
    assert(file !== undefined, "the projection is given");
    assert(file.kind === "write", "the projection is a write");
    assert(checks !== undefined, "its checks file is given");
    assert(checks.kind === "write", "the checks file is a write");
    assert(declaration !== undefined, "its declaration is given");
    assert(declaration.kind === "write", "the declaration is a write");
    assert(checksDeclaration !== undefined, "the checks file's declaration is given");
    assert(checksDeclaration.kind === "write", "the checks file's declaration is a write");
    const readAt = vi
      .fn<ProjectionFiles["readAt"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { presence: "present", text: file.text } })
      .mockReturnValueOnce({ outcome: "ok", value: { presence: "present", text: checks.text } })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present", text: declaration.text },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present", text: checksDeclaration.text },
      });

    const outcome = await createProjectionRunner({
      projectionFiles,
      readAt,
      readings: [[paths.kept, CLASS_RULE_ON]],
      governance,
    }).run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "current",
        slices: [],
      },
    });
  });
});

describe("createRequestChecksRunner, over Hone's naming check bound at an edition", () => {
  it.each([
    { edition: "2", reuses: "typescript-eslint" },
    { edition: "3", reuses: "typescript-eslint-extended" },
  ] as const)("reads the naming rule from $reuses at edition $edition", async (row) => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const edition = createEdition(row.edition);
    assert(edition.outcome === "ok");
    const rule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const read = vi.fn<ReusedRulePort["read"]>().mockReturnValue({ outcome: "ok", value: rule });
    const { runner } = createSourceRecordingRunner({
      projectionFiles: projectionFiles,
      kept: built.value,
      reusedRules: { read },
    });

    await runner.run({
      ...createClassCheckRequest({ kept: built.value }),
      checks: [
        {
          name: "naming-convention",
          symptom: { ruleSet: TOOL_RULE_SET, name: "name-off-its-casing", title: "Name off" },
          engines: [{ name: "eslint" }],
        },
      ],
      judged: [
        {
          binding: {
            address: "name-off-its-casing#naming-convention",
            ruleSet: TOOL_RULE_SET,
            engine: "eslint",
            checkOptions: { kind: "piece" },
            pieceRoot: `${REAL_INSTALL_ROOT}/src/infrastructure/engines/eslint/name-off-its-casing/naming-convention`,
            settings: {
              pluginNamespace: "hone-name-off-its-casing",
              reuses: "typescript-eslint",
              rule: "naming-convention",
            },
            anchor: { kind: "keyword", keyword: "identifier" },
            settingValues: {},
            edition: edition.value,
          },
          files: [built.value],
        },
      ],
    });

    expect(read.mock.calls).toEqual([[{ reuses: row.reuses, rule: "naming-convention" }]]);
  });
});

describe("createRequestChecksRunner, over a team's check whose piece reuses an outside rule", () => {
  const ACME_RULES_ON = createCheckedReading([
    { ruleId: "acme/no-reassign", state: CONFIGURED_ON },
    { ruleId: "acme/no-rebind", state: CONFIGURED_ON },
  ]);

  const REUSED_RULE_ON = createCheckedReading([
    { ruleId: "acme/no-param-reassign", state: CONFIGURED_ON },
  ]);

  const createReusingCheck = (request: { readonly acme: TeamRuleSet }): EngineCheck => ({
    name: "no-reassign",
    symptom: { ruleSet: request.acme, name: "team-only", title: "Team only" },
    engines: [{ name: "eslint" }],
  });

  const createReusingBinding = (request: { readonly acme: TeamRuleSet }) =>
    ({
      address: "team-only#no-reassign",
      ruleSet: request.acme,
      engine: "eslint",
      checkOptions: { kind: "piece" },
      pieceRoot: `${SCRATCH_REPO_ROOT}/rules/no-reassign`,
      settings: { pluginNamespace: "acme", reuses: "eslint", rule: "no-param-reassign" },
      anchor: { kind: "file" },
      settingValues: {},
    }) satisfies Omit<LintCheckBinding, "edition">;

  const PLUGIN_NOT_INSTALLED: RunnerFailure = {
    kind: "toolchain-unavailable",
    peers: [
      {
        packageName: "@typescript-eslint/eslint-plugin",
        peer: "optional",
        supported: "^8.73.0",
        found: { state: "not-installed" },
      },
    ],
  };

  const createReusingRun = (request: {
    readonly acme: TeamRuleSet;
    readonly paths: { readonly kept: RepoPath };
    readonly edition: Edition;
  }) => ({
    ...createClassCheckRequest(request.paths),
    checks: [createReusingCheck({ acme: request.acme })] satisfies [EngineCheck],
    judged: [
      {
        binding: { ...createReusingBinding({ acme: request.acme }), edition: request.edition },
        files: [request.paths.kept],
      },
    ] satisfies [{ readonly binding: LintCheckBinding; readonly files: readonly RepoPath[] }],
  });

  const createTwoPieceRun = (request: {
    readonly acme: TeamRuleSet;
    readonly paths: { readonly kept: RepoPath };
    readonly edition: Edition;
    readonly rule: string;
  }) => {
    const { rule } = request;
    const run = createReusingRun(request);
    const [reassignCheck] = run.checks;
    const [{ binding: reassignBinding, files }] = run.judged;
    return {
      ...run,
      checks: [reassignCheck, { ...reassignCheck, name: rule }],
      judged: [
        { binding: reassignBinding, files },
        {
          binding: {
            ...reassignBinding,
            address: `team-only#${rule}`,
            pieceRoot: `/team/rules/${rule}`,
            settings: { pluginNamespace: "acme", reuses: "eslint", rule },
          },
          files,
        },
      ],
    } as const;
  };

  const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };

  const REUSED_RULE_READ = { outcome: "ok", value: reusedRule } as const;

  const createTypescriptReusingBinding = (request: { readonly acme: TeamRuleSet }) =>
    ({
      ...createReusingBinding(request),
      settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
    }) satisfies Omit<LintCheckBinding, "edition">;

  const createReusingRunner = (request: {
    readonly read: ReusedRulePort["read"];
    readonly kept: RepoPath;
    readonly projectionFiles: EslintProjectionFiles;
  }) => {
    const { read, projectionFiles } = request;
    const createGovernanceInstance = vi.fn<EslintPort["createGovernanceInstance"]>();
    const reusingRunner = createRepositoryRunner({
      projectionFiles,
      repository: createRepositoryHolding({
        readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      }),
      eslint: {
        ...eslint,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: () => Promise.resolve({ outcome: "ok", value: { read } }),
        },
        createQueryInstance: () => createQueryReading([[request.kept, REUSED_RULE_ON]]),
        createGovernanceInstance,
      },
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
    });
    return { reusingRunner, createGovernanceInstance };
  };

  const runReusingCheck = async (request: {
    readonly acme: TeamRuleSet;
    readonly edition: Edition;
    readonly paths: { readonly kept: RepoPath };
    readonly projectionFiles: EslintProjectionFiles;
  }) => {
    const read = vi.fn<ReusedRulePort["read"]>().mockReturnValue(REUSED_RULE_READ);
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "ok", value: { read } });
    const createGovernanceInstance = vi
      .fn<EslintPort["createGovernanceInstance"]>()
      .mockReturnValue(lintingNothing());
    const reusingEslint: EslintPort = {
      ...eslint,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read: readSources,
      },
      createQueryInstance: vi
        .fn<EslintPort["createQueryInstance"]>()
        .mockReturnValue(createQueryReading([[request.paths.kept, REUSED_RULE_ON]])),
      createGovernanceInstance,
    };
    const repository = createRepositoryHolding({
      readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
    });
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const reusingRunner = createRepositoryRunner({
      projectionFiles: request.projectionFiles,
      repository,
      eslint: reusingEslint,
      modules: { load },
    });
    const outcome = await reusingRunner.run(createReusingRun(request));
    return { outcome, read, readSources, createGovernanceInstance, load };
  };

  const ACME_MODULE_SETTINGS = {
    pluginNamespace: "acme",
    pluginModule: "acme-plugin.ts",
    rule: "no-reassign",
    options: [{ props: true }],
  };

  const ACME_MODULE_PATH = path.join({
    segments: [SCRATCH_REPO_ROOT, "rules", "no-reassign", "acme-plugin.ts"],
  });

  const ACME_MODULE_LOADED = {
    outcome: "ok",
    value: { default: { rules: { "no-reassign": reusedRule, "no-rebind": reusedRule } } },
  } as const;

  const GOVERNED_RULE = { meta: { type: "suggestion" }, create: expect.any(Function) };

  const GOVERNED_HONE_PLUGIN = {
    meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
    rules: {
      "misnamed-disable": {
        create: expect.any(Function),
        meta: {
          docs: {
            description:
              "Reports a disable comment naming a rule of Hone's namespace that is no check.",
          },
          messages: { misnamed: "{{text}}" },
          schema: [],
          type: "problem",
        },
      },
    },
  };

  it("loads a team plugin from its module in the piece root, and hands the governance lint each selected rule with its options, then the misnamed-disable rule", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const paths = { kept: built.value };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createGovernanceInstance = vi
      .fn<EslintPort["createGovernanceInstance"]>()
      .mockReturnValue(lintingNothing());
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue(ACME_MODULE_LOADED);
    const runner = createRepositoryRunner({
      projectionFiles,
      repository: createRepositoryHolding({
        readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      }),
      eslint: {
        ...eslint,
        createQueryInstance: () => createQueryReading([[paths.kept, ACME_RULES_ON]]),
        createGovernanceInstance,
      },
      modules: { load },
    });

    await runner.run({
      ...createReusingRun({ acme: { name: acme.value }, paths, edition: firstEdition.value }),
      judged: [
        {
          binding: {
            ...createReusingBinding({ acme: { name: acme.value } }),
            settings: ACME_MODULE_SETTINGS,
            edition: firstEdition.value,
          },
          files: [paths.kept],
        },
      ],
    });

    expect(load).toHaveBeenCalledExactlyOnceWith({ path: ACME_MODULE_PATH });
    expect(createGovernanceInstance).toHaveBeenCalledExactlyOnceWith({
      repoRoot: SCRATCH_REPO_ROOT,
      plugins: {
        acme: { rules: { "no-reassign": GOVERNED_RULE, "no-rebind": GOVERNED_RULE } },
        hone: GOVERNED_HONE_PLUGIN,
      },
      rules: [
        { ruleId: "acme/no-reassign", options: [{ props: true }] },
        { ruleId: "hone/misnamed-disable", options: [] },
      ],
    });
  });

  const createClassGovernanceRunner = (request: { readonly kept: RepoPath }) => {
    const projectionFiles = createEslintProjectionFiles();
    const governance = lintingNothing();
    const createGovernanceInstance = vi
      .fn<EslintPort["createGovernanceInstance"]>()
      .mockReturnValue(governance);
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { default: { rules: { "no-class-authoring": reusedRule } } },
    });
    const runner = createRepositoryRunner({
      projectionFiles,
      repository: createRepositoryHolding({
        readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      }),
      eslint: {
        ...eslint,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: () => Promise.resolve({ outcome: "ok", value: READING_NO_SOURCE }),
        },
        createQueryInstance: () => createQueryReading([[request.kept, CLASS_RULE_ON]]),
        createGovernanceInstance,
      },
      modules: { load },
    });
    return { runner, createGovernanceInstance, governance };
  };

  it("lints the files of a folder with that folder's options, apart from the other files", async () => {
    const paths = { kept: "kept.ts", ui: "ui", button: "ui/button.ts" };
    assert(areRepoPaths(paths));
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const { runner, createGovernanceInstance, governance } = createClassGovernanceRunner({
      kept: paths.kept,
    });

    await runner.run({
      ...createClassCheckRequest({ kept: paths.kept }),
      judged: [
        {
          binding: {
            ...CLASS_BINDING,
            edition: edition.value,
            folderOptions: [
              {
                folder: paths.ui,
                checkOptions: { kind: "filename-case", casings: ["PascalCase"] },
              },
            ],
          },
          files: [paths.kept, paths.button],
        },
      ],
    });
    const [keptCreation, folderCreation, ...others] = createGovernanceInstance.mock.calls;
    assert.isDefined(keptCreation);
    assert.isDefined(folderCreation);
    const [{ rules: keptRules }] = keptCreation;
    const [{ rules: folderRules }] = folderCreation;

    expect(others).toEqual([]);
    expect(keptRules).toEqual([
      { ruleId: "hone/authored-class-or-this#class-keyword", options: [] },
      { ruleId: "hone/misnamed-disable", options: [] },
    ]);
    expect(folderRules).toEqual([
      {
        ruleId: "hone/authored-class-or-this#class-keyword",
        options: [{ casings: ["PascalCase"] }],
      },
      { ruleId: "hone/misnamed-disable", options: [] },
    ]);
    expect(governance.lintFiles).toHaveBeenNthCalledWith(1, { files: ["kept.ts"] });
    expect(governance.lintFiles).toHaveBeenNthCalledWith(2, { files: ["ui/button.ts"] });
  });

  it("governs with each of Hone's own rules, and a misnamed-disable rule that knows every check's rule id, selected or not", async () => {
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runner, createGovernanceInstance } = createClassGovernanceRunner({ kept: kept.value });
    const loc = { start: { line: 2, column: 0 }, end: { line: 2, column: 40 } };
    const staticMembersDisable =
      " eslint-disable-line hone/authored-class-or-this#static-members-only";
    const getAllComments = vi.fn<() => readonly unknown[]>().mockReturnValue([
      {
        type: "Line",
        value: " eslint-disable-line hone/authored-class-or-this#class-keyword",
        loc,
      },
      { type: "Line", value: " eslint-disable-line hone/authored-class-or-this#gone", loc },
      { type: "Line", value: staticMembersDisable, loc },
    ]);
    const report = vi.fn<RuleContext["report"]>();

    await runner.run({
      ...createClassCheckRequest({ kept: kept.value }),
      checks: [CLASS_KEYWORD_CHECK, { ...CLASS_KEYWORD_CHECK, name: "static-members-only" }],
      judged: [
        { binding: { ...CLASS_BINDING, edition: editionSchema.parse("1") }, files: [kept.value] },
      ],
    });
    const [creation] = createGovernanceInstance.mock.calls;
    assert.isDefined(creation);
    const [{ plugins }] = creation;
    const loaded = eslintPluginModuleSchema.parse({ default: plugins["hone"] });
    const { "misnamed-disable": misnamedDisable, ...checkRules } = loaded.default.rules;
    assert.isDefined(misnamedDisable);
    const listeners = misnamedDisable.create({ report, sourceCode: { getAllComments } });
    const listen = listeners[WHOLE_FILE_LISTENER];
    assert.isDefined(listen);
    listen();

    expect(checkRules).toEqual({
      "authored-class-or-this#class-keyword": expect.any(Object),
      "authored-class-or-this#static-members-only": expect.any(Object),
    });
    expect(report).toHaveBeenCalledExactlyOnceWith({
      loc,
      messageId: "misnamed",
      data: { text: "// eslint-disable-line hone/authored-class-or-this#gone" },
    });
  });

  it("fails naming a team plugin module that cannot load, and lints nothing", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const paths = { kept: built.value };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createGovernanceInstance = vi.fn<EslintPort["createGovernanceInstance"]>();
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: ACME_MODULE_PATH,
        detail: "Cannot find module",
      },
    });
    const runner = createRepositoryRunner({
      projectionFiles,
      repository: createRepositoryHolding({
        readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      }),
      eslint: {
        ...eslint,
        createQueryInstance: () => createQueryReading([[paths.kept, ACME_RULES_ON]]),
        createGovernanceInstance,
      },
      modules: { load },
    });

    const outcome = await runner.run({
      ...createReusingRun({ acme: { name: acme.value }, paths, edition: firstEdition.value }),
      judged: [
        {
          binding: {
            ...createReusingBinding({ acme: { name: acme.value } }),
            settings: ACME_MODULE_SETTINGS,
            edition: firstEdition.value,
          },
          files: [paths.kept],
        },
      ],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: {
            kind: "namespace-plugin-unbuilt",
            namespace: "acme",
            fault: {
              kind: "plugin-unloadable",
              path: ACME_MODULE_PATH,
              detail: "Cannot find module",
            },
          },
        },
      ],
    });
    expect(createGovernanceInstance).not.toHaveBeenCalled();
  });

  it("loads once a module two checks share, and governs with the rules of both", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const paths = { kept: built.value };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createGovernanceInstance = vi
      .fn<EslintPort["createGovernanceInstance"]>()
      .mockReturnValue(lintingNothing());
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue(ACME_MODULE_LOADED);
    const binding = {
      ...createReusingBinding({ acme: { name: acme.value } }),
      edition: firstEdition.value,
    };
    const runner = createRepositoryRunner({
      projectionFiles,
      repository: createRepositoryHolding({
        readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
      }),
      eslint: {
        ...eslint,
        createQueryInstance: () => createQueryReading([[paths.kept, ACME_RULES_ON]]),
        createGovernanceInstance,
      },
      modules: { load },
    });

    await runner.run({
      ...createReusingRun({ acme: { name: acme.value }, paths, edition: firstEdition.value }),
      checks: [
        createReusingCheck({ acme: { name: acme.value } }),
        { ...createReusingCheck({ acme: { name: acme.value } }), name: "no-rebind" },
      ],
      judged: [
        { binding: { ...binding, settings: ACME_MODULE_SETTINGS }, files: [paths.kept] },
        {
          binding: {
            ...binding,
            address: "team-only#no-rebind",
            settings: { ...ACME_MODULE_SETTINGS, rule: "no-rebind" },
          },
          files: [paths.kept],
        },
      ],
    });

    expect(load).toHaveBeenCalledExactlyOnceWith({ path: ACME_MODULE_PATH });
    expect(createGovernanceInstance).toHaveBeenCalledExactlyOnceWith({
      repoRoot: SCRATCH_REPO_ROOT,
      plugins: {
        acme: { rules: { "no-reassign": GOVERNED_RULE, "no-rebind": GOVERNED_RULE } },
        hone: GOVERNED_HONE_PLUGIN,
      },
      rules: [
        { ruleId: "acme/no-reassign", options: [{ props: true }] },
        { ruleId: "acme/no-rebind", options: [{ props: true }] },
        { ruleId: "hone/misnamed-disable", options: [] },
      ],
    });
  });

  it("lints with the rule the reused rules port gives, under the team's namespace", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = await runReusingCheck({
      acme: { name: acme.value },
      projectionFiles,
      paths,
      edition: firstEdition.value,
    });

    expect(run.outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.mjs",
        slices: [{ file: "hone.eslint.checks.mjs", state: "out-of-date" }],
      },
    });
    expect(run.readSources.mock.calls).toEqual([[{ sources: ["eslint"] }]]);
    expect(run.read.mock.calls).toEqual([[{ reuses: "eslint", rule: "no-param-reassign" }]]);
  });

  it("governs with the reused rule under the team's namespace and loads no plugin module", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = await runReusingCheck({
      acme: { name: acme.value },
      projectionFiles,
      paths,
      edition: firstEdition.value,
    });

    expect(run.outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.mjs",
        slices: [{ file: "hone.eslint.checks.mjs", state: "out-of-date" }],
      },
    });
    expect(run.load).not.toHaveBeenCalled();
    expect(run.createGovernanceInstance.mock.calls).toEqual([
      [
        {
          plugins: {
            acme: { rules: { "no-param-reassign": reusedRule } },
            hone: GOVERNED_HONE_PLUGIN,
          },
          repoRoot: SCRATCH_REPO_ROOT,
          rules: [
            { ruleId: "acme/no-param-reassign", options: [] },
            { ruleId: "hone/misnamed-disable", options: [] },
          ],
        },
      ],
    ]);
  });

  it("fails naming the piece, its rule and its source when the reused rules port does not hold the rule", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const read = vi.fn<ReusedRulePort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-param-reassign" },
    });
    const { reusingRunner, createGovernanceInstance } = createReusingRunner({
      read,
      kept,
      projectionFiles,
    });

    const reusingRun = createReusingRun({
      acme: { name: acme.value },
      paths,
      edition: firstEdition.value,
    });
    const [
      {
        binding: { pieceRoot },
      },
    ] = reusingRun.judged;

    const outcome = await reusingRunner.run(reusingRun);

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot,
          detail: { kind: "rule-missing", reuses: "eslint", rule: "no-param-reassign" },
        },
      ],
    });
    expect(createGovernanceInstance).not.toHaveBeenCalled();
  });

  it("fails naming the one piece whose reused rule needs type information, beside another piece of its namespace", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { read } = createReusedRulePort({
      eslint: {
        state: "read",
        rules: {
          "no-param-reassign": reusedRule,
          typed: {
            ...reusedRule,
            meta: { type: "suggestion", docs: { requiresTypeChecking: true } },
          },
        },
      },
      "typescript-eslint": { state: "unread" },
      "typescript-eslint-extended": { state: "unread" },
    });
    const { reusingRunner, createGovernanceInstance } = createReusingRunner({
      read,
      kept: paths.kept,
      projectionFiles,
    });
    const twoPieceRun = createTwoPieceRun({
      acme: { name: acme.value },
      paths,
      edition: firstEdition.value,
      rule: "typed",
    });

    const outcome = await reusingRunner.run(twoPieceRun);

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/team/rules/typed",
          detail: { kind: "rule-needs-types", reuses: "eslint", rule: "typed" },
        },
      ],
    });
    expect(createGovernanceInstance).not.toHaveBeenCalled();
  });

  it("asks only for the package its selected checks reuse, and fails the run as that package is unavailable", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "failed", error: [PLUGIN_NOT_INSTALLED] });
    const createGovernanceInstance = vi.fn<EslintPort["createGovernanceInstance"]>();
    const reusingEslint: EslintPort = {
      ...eslint,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read: readSources,
      },
      createQueryInstance: () => createQueryReading([[paths.kept, CLASS_RULE_ON]]),
      createGovernanceInstance,
    };
    const repository = createRepositoryHolding({
      readAt: createRootReads({ current: PROJECTION_THAT_DIFFERS }),
    });
    const reusingRunner = createRepositoryRunner({
      projectionFiles,
      repository,
      eslint: reusingEslint,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
    });

    const outcome = await reusingRunner.run({
      ...createClassCheckRequest(paths),
      checks: [CLASS_KEYWORD_CHECK, createReusingCheck({ acme: { name: acme.value } })],
      judged: [
        { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] },
        {
          binding: {
            ...createTypescriptReusingBinding({ acme: { name: acme.value } }),
            edition: firstEdition.value,
          },
          files: [paths.kept],
        },
      ],
    });

    expect({
      outcome,
      asked: readSources.mock.calls,
      linted: createGovernanceInstance.mock.calls,
    }).toEqual({
      outcome: { outcome: "failed", error: [PLUGIN_NOT_INSTALLED] },
      asked: [[{ sources: ["typescript-eslint"] }]],
      linted: [],
    });
  });

  it("asks for no reused package when no selected check reuses a rule", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runner, readSources, paths } = createSourceRecordingRunner({
      projectionFiles,
      kept: built.value,
      reusedRules: READING_NO_SOURCE,
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect({ outcome, asked: readSources.mock.calls }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "out-of-date",
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
      asked: [[{ sources: [] }]],
    });
  });

  it("fails the run when a selected check's reused source was not read, naming the piece and the source", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runner, paths } = createSourceRecordingRunner({
      projectionFiles,
      kept: built.value,
      reusedRules: READING_NO_SOURCE,
    });
    const pieceFile = path.join({
      segments: [
        REAL_INSTALL_ROOT,
        "src/infrastructure/engines/eslint/authored-class-or-this/static-members-only/piece.json",
      ],
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      checks: [CLASS_KEYWORD_CHECK, { ...CLASS_KEYWORD_CHECK, name: "static-members-only" }],
      judged: [
        {
          binding: {
            ...CLASS_BINDING,
            address: "authored-class-or-this#static-members-only",
            settings: {
              pluginNamespace: "hone",
              reuses: "typescript-eslint",
              rule: "no-extraneous-class",
            },
            edition: firstEdition.value,
          },
          files: [paths.kept],
        },
      ],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: {
            kind: "piece-unbuilt",
            pieceFile,
            fault: {
              kind: "source-unread",
              reuses: "typescript-eslint",
              rule: "no-extraneous-class",
            },
          },
        },
      ],
    });
  });

  it("builds Hone's rule for an unselected check whose reused source was not read as one that reports nothing", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runner, paths } = createSourceRecordingRunner({
      projectionFiles,
      kept: built.value,
      reusedRules: READING_NO_SOURCE,
    });

    const outcome = await runner.run({
      ...createClassCheckRequest(paths),
      checks: [CLASS_KEYWORD_CHECK, { ...CLASS_KEYWORD_CHECK, name: "static-members-only" }],
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] }],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "hone.eslint.mjs",
        slices: [],
      },
    });
  });

  it("asks for no reused package a selected check of another engine reuses", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runner, readSources, paths } = createSourceRecordingRunner({
      projectionFiles,
      kept: built.value,
      reusedRules: READING_NO_SOURCE,
    });

    await runner.run({
      ...createClassCheckRequest(paths),
      judged: [
        { binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [paths.kept] },
        {
          binding: {
            ...CLASS_BINDING,
            address: "positional-parameters#parameter-count",
            engine: "oxlint",
            settings: {
              pluginNamespace: "hone-positional-parameters",
              reuses: "typescript-eslint",
              rule: "max-params",
            },
            edition: firstEdition.value,
          },
          files: [paths.kept],
        },
      ],
    });

    expect(readSources.mock.calls).toEqual([[{ sources: [] }]]);
  });

  it("projects, in the checks file, one import of the reused rules export for two pieces that reuse one package", async () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { checks: checksProjection } = projectionFiles.checks.mjs;
    const built = createRepoPath("kept.ts");
    assert(built.outcome === "ok");
    const kept = built.value;
    const paths = { checksProjection, kept };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const realModules = createDefaultModuleLoaderPort({});
    const projecting = createRequestChecksRunner({
      projectionFiles,
      ports: {
        readReplacedRuleId: vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined),
        repositoryAt: vi.fn<ChecksRunnerPorts["repositoryAt"]>(),
        coreInstall: vi.fn<ChecksRunnerPorts["coreInstall"]>().mockReturnValue({
          outcome: "ok",
          value: { form: "package", root: "/install", name: "@hailstails/hone" },
        }),
        modules: realModules,
        path,
        eslint,
      },
      platform: {
        fileText: createDefaultFileTextPort({}),
        fileRemoval: createDefaultFileRemovalPort({}),
        modules: realModules,
        path,
        eslint,
        moduleExtension: ".ts",
      },
    });

    const twoPieceRun = createTwoPieceRun({
      acme: { name: acme.value },
      paths,
      edition: firstEdition.value,
      rule: "no-var",
    });

    const outcome = await projecting.project(twoPieceRun);

    assert(outcome.outcome === "ok");

    expect(outcome.value[1]).toEqual({
      kind: "write",
      file: paths.checksProjection,
      text: 'import hone from "@hailstails/hone/eslint-plugin";\nimport plugin0 from "@hailstails/hone/reused-rules/eslint";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone, "acme": plugin0 }, rules: { "acme/no-param-reassign": "error", "acme/no-var": "error" } }];\n',
    });
  });
});

const mapTeamPathsToProjectionFiles = (request: {
  readonly configuration: RepoPath;
  readonly declaration: RepoPath;
  readonly checks: RepoPath;
  readonly checksDeclaration: RepoPath;
  readonly tsConfiguration: RepoPath;
  readonly tsChecks: RepoPath;
}): EslintProjectionFiles => ({
  checks: {
    mjs: {
      kind: "mjs",
      configuration: request.configuration,
      declaration: request.declaration,
      checks: request.checks,
      checksDeclaration: request.checksDeclaration,
      checksImport: "team.checks.mjs",
    },
    ts: {
      kind: "ts",
      configuration: request.tsConfiguration,
      checks: request.tsChecks,
      checksImport: "team.checks.js",
    },
  },
});

describe("createRequestChecksRunner, over the projection files it is handed", () => {
  it("projects the mjs files it is handed, the root importing the checks file it is handed", async () => {
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const built = {
      configuration: "team.eslint.mjs",
      declaration: "team.eslint.d.mts",
      checks: "team.checks.mjs",
      checksDeclaration: "team.checks.d.mts",
      tsConfiguration: "team.eslint.ts",
      tsChecks: "team.checks.ts",
    } as const;
    assert(areRepoPaths(built));
    const { configuration, declaration, checks, checksDeclaration, tsConfiguration, tsChecks } =
      built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver } = createProjectingRunner({
      projectionFiles: mapTeamPathsToProjectionFiles({
        configuration,
        declaration,
        checks,
        checksDeclaration,
        tsConfiguration,
        tsChecks,
      }),
    });

    const projected = await runnerOver.project({
      ...createClassCheckRequest({ kept: kept.value }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept.value] }],
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: "team.eslint.mjs",
          text: expect.stringContaining('from "./team.checks.mjs"'),
        },
        {
          kind: "write",
          file: "team.checks.mjs",
          text: expect.stringContaining('ignores: ["team.eslint.d.mts", "team.checks.d.mts"]'),
        },
        { kind: "write", file: "team.eslint.d.mts", text: DECLARATION_TEXT },
        { kind: "write", file: "team.checks.d.mts", text: DECLARATION_TEXT },
      ],
    });
  });

  it("removes the mjs files it is handed as the left-over files when it projects ts", async () => {
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const built = {
      configuration: "team.eslint.mjs",
      declaration: "team.eslint.d.mts",
      checks: "team.checks.mjs",
      checksDeclaration: "team.checks.d.mts",
      tsConfiguration: "team.eslint.ts",
      tsChecks: "team.checks.ts",
    } as const;
    assert(areRepoPaths(built));
    const { configuration, declaration, checks, checksDeclaration, tsConfiguration, tsChecks } =
      built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { runnerOver } = createProjectingRunner({
      projectionFiles: mapTeamPathsToProjectionFiles({
        configuration,
        declaration,
        checks,
        checksDeclaration,
        tsConfiguration,
        tsChecks,
      }),
      fileText: fileTextWithPresence(
        new Map([
          [path.join({ segments: [SCRATCH_REPO_ROOT, "team.eslint.mjs"] }), "present"],
          [path.join({ segments: [SCRATCH_REPO_ROOT, "team.checks.d.mts"] }), "present"],
          [path.join({ segments: [SCRATCH_REPO_ROOT, "hone.eslint.mjs"] }), "present"],
        ]),
      ),
    });

    const projected = await runnerOver.project({
      ...createClassCheckRequest({ kept: kept.value }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept.value] }],
      projectionKind: "ts",
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: "team.eslint.ts", text: expect.any(String) },
        { kind: "write", file: "team.checks.ts", text: expect.any(String) },
        { kind: "remove", file: "team.eslint.mjs" },
        { kind: "remove", file: "team.checks.d.mts" },
      ],
    });
  });

  it("reads the mjs files it is handed, naming them out of date and the ts checks file it is handed as left over", async () => {
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");
    const built = {
      configuration: "team.eslint.mjs",
      declaration: "team.eslint.d.mts",
      checks: "team.checks.mjs",
      checksDeclaration: "team.checks.d.mts",
      tsConfiguration: "team.eslint.ts",
      tsChecks: "team.checks.ts",
    } as const;
    assert(areRepoPaths(built));
    const { configuration, declaration, checks, checksDeclaration, tsConfiguration, tsChecks } =
      built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const outcome = await createProjectionReadingRunner({
      projectionFiles: mapTeamPathsToProjectionFiles({
        configuration,
        declaration,
        checks,
        checksDeclaration,
        tsConfiguration,
        tsChecks,
      }),
      readAt: createRootReads({ current: { presence: "present", text: "" } }),
      readings: [[kept.value, CLASS_RULE_ON]],
      governance: lintingNothing(),
      fileText: fileTextWithPresence(
        new Map([[path.join({ segments: [SCRATCH_REPO_ROOT, "team.checks.ts"] }), "present"]]),
      ),
    }).run({
      ...createClassCheckRequest({ kept: kept.value }),
      judged: [{ binding: { ...CLASS_BINDING, edition: firstEdition.value }, files: [kept.value] }],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        projection: "out-of-date",
        projectionFile: "team.eslint.mjs",
        slices: [
          { file: "team.checks.mjs", state: "out-of-date" },
          { file: "team.checks.ts", state: "left-over" },
        ],
      },
    });
  });
});

const SCOPED_TEST_FILES = {
  suffixes: ["test"],
  folders: ["__tests__"],
  integrationSuffixes: [],
} satisfies NamedEslintRunRequest["testFiles"];

const SCOPED_PROJECTION_TEXT =
  'import checks from "./hone.eslint.checks.mjs";\nexport default [...checks,\n{\n  name: "hone/checks/tests",\n  files: [\n    "**/__tests__/**/*.{ts,tsx}",\n    "**/*.test.{ts,tsx}",\n  ],\n  ignores: [\n    "**/*.d.ts",\n    "**/*.d.mts",\n    "**/*.d.cts",\n    "**/node_modules/**",\n    "**/dist/**",\n    "**/build/**",\n    "**/coverage/**",\n    "**/.git/**",\n    "vendor/**",\n    "hone.eslint.d.mts",\n    "hone.eslint.checks.d.mts",\n  ],\n  rules: {\n    "hone/authored-class-or-this#class-keyword": "error",\n  },\n}];\n';

const SCOPED_CHECKS_MODULE_TEXT =
  'import hone from "../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n';

const createScopedRootReads = () =>
  vi
    .fn<ProjectionFiles["readAt"]>()
    .mockReturnValueOnce({
      outcome: "ok",
      value: { presence: "present", text: SCOPED_PROJECTION_TEXT },
    })
    .mockReturnValueOnce({
      outcome: "ok",
      value: { presence: "present", text: SCOPED_CHECKS_MODULE_TEXT },
    })
    .mockReturnValueOnce({ outcome: "ok", value: DECLARATION_PRESENT })
    .mockReturnValueOnce({ outcome: "ok", value: DECLARATION_PRESENT });

const createScopedRepository = (request: {
  readonly readAt: ProjectionFiles["readAt"];
}): Partial<ChecksRepository> => ({
  projectionFiles: {
    readAt: request.readAt,
    writeAt: vi.fn<ProjectionFiles["writeAt"]>(),
    removeAt: vi.fn<ProjectionFiles["removeAt"]>(),
  },
  sourceLines: vi
    .fn<ChecksRepository["sourceLines"]>()
    .mockReturnValue({ outcome: "ok", value: ["class Order {}"] }),
});

const createScopedRunRequest = (request: {
  readonly files: readonly RepoPath[];
  readonly edition: Edition;
}) => ({
  ...SELECTING_THE_CLASS_CHECK,
  testFiles: SCOPED_TEST_FILES,
  trackedPaths: request.files,
  judged: [
    {
      binding: { ...CLASS_BINDING, edition: request.edition, scope: "tests" as const },
      files: request.files,
    },
  ],
});

describe("createRequestChecksRunner, over a test-scoped check and the run's test files", () => {
  it("reports a hit only at the file the run's test folders make a test", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      test: "src/__tests__/a.ts",
      production: "src/a.ts",
    } as const;
    assert(areRepoPaths(built));
    const { test, production } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue({
      outcome: "ok",
      value: [
        { filePath: `${SCRATCH_REPO_ROOT}/src/__tests__/a.ts`, messages: [CLASS_LINT_MESSAGE] },
        { filePath: `${SCRATCH_REPO_ROOT}/src/a.ts`, messages: [CLASS_LINT_MESSAGE] },
      ],
    });

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [test, CLASS_RULE_ON],
        [production, CLASS_RULE_ON],
      ]),
      governance: { lintFiles },
      repository: createScopedRepository({ readAt: createScopedRootReads() }),
    }).run(createScopedRunRequest({ files: [test, production], edition: firstEdition.value }));

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        hits: [
          {
            file: test,
            check: "authored-class-or-this#class-keyword",
            anchor: { line: 1, column: 0 },
            snippet: "class Order {}",
          },
        ],
        measured: [{ file: test, check: "authored-class-or-this#class-keyword" }],
        inapplicable: [{ file: production, check: "authored-class-or-this#class-keyword" }],
        projection: "current",
        slices: [],
      },
    });
  });

  it("reports an ignore only at the file the run's test folders make a test", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      test: "src/__tests__/a.ts",
      production: "src/a.ts",
    } as const;
    assert(areRepoPaths(built));
    const { test, production } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [test, IGNORED_READING],
        [production, IGNORED_READING],
      ]),
      governance: lintingNothing(),
      repository: createScopedRepository({ readAt: createScopedRootReads() }),
    }).run(createScopedRunRequest({ files: [test, production], edition: firstEdition.value }));

    expect(outcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_FOUND,
        nativeExceptions: [
          { kind: "ignore", check: "authored-class-or-this#class-keyword", file: test },
        ],
        projection: "current",
        slices: [],
      },
    });
  });

  it("holds the projection not in effect when the team's config leaves the rule out of a test file the run's test folders name", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      test: "src/__tests__/a.ts",
      production: "src/a.ts",
    } as const;
    assert(areRepoPaths(built));
    const { test, production } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const governance = lintingNothing();

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [test, CLASS_RULE_ABSENT],
        [production, CLASS_RULE_ON],
      ]),
      governance,
      repository: createScopedRepository({ readAt: createScopedRootReads() }),
    }).run(createScopedRunRequest({ files: [test, production], edition: firstEdition.value }));
    const linted = vi.mocked(governance.lintFiles).mock.calls;

    expect({ outcome, linted }).toEqual({
      outcome: {
        outcome: "ok",
        value: {
          ...NOTHING_FOUND,
          projection: "not-included",
          projectionFile: "hone.eslint.mjs",
          cause: {
            kind: "eslint-rule-unconfigured",
            ruleId: "hone/authored-class-or-this#class-keyword",
          },
          slices: [],
        },
      },
      linted: [],
    });
  });

  it("names a package file unapplied when the team's config leaves the rule out of a test file the run's test folders name", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = {
      test: "packages/web/src/__tests__/a.ts",
      production: "packages/web/src/a.ts",
      rootProjection: "disciplines.eslint.mjs",
      webProjection: "packages/web/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { test, production, rootProjection, webProjection } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const checksRunnerRequest = createQueryRequest({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      governance: lintingNothing(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([
        [test, NAMED_CLASS_RULE_ABSENT],
        [production, NAMED_CLASS_RULE_ABSENT],
      ]),
    });

    const measured = await runNamedConfiguration({
      ...checksRunnerRequest,
      run: createScopedRunRequest({ files: [test, production], edition: firstEdition.value }),
      names: {
        settingsFile: "disciplines.json",
        configuration: rootProjection,
        packageFiles: [webProjection],
        ruleIds: new Map([["authored-class-or-this#class-keyword", "hone/no-class"]]),
      },
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: {
        report: {
          ...NOTHING_FOUND,
          projection: "not-included",
          projectionFile: "disciplines.eslint.mjs",
          cause: { kind: "eslint-rule-unconfigured", ruleId: "hone/no-class" },
          slices: [],
        },
        unappliedSlices: [webProjection],
      },
    });
  });

  it("reports a package's file current when it holds the scoped block written relative to the package", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const built = { kept: "kept.ts", webConfig: "packages/web/eslint.config.mjs" } as const;
    assert(areRepoPaths(built));
    const { kept, webConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const outcome = await createQueryRunner({
      projectionFiles,
      readAt: vi.fn<ProjectionFiles["readAt"]>(),
      fileText: createDefaultFileTextPort({}),
      query: createQueryReading([[kept, CLASS_RULE_ON]]),
      governance: lintingNothing(),
      repository: createScopedRepository({
        readAt: createSliceReads({
          ...SLICE_READS_AS_PROJECT_WRITES,
          root: {
            presence: "present",
            text: 'import checks from "./hone.eslint.checks.mjs";\nexport default [...checks,\n{\n  name: "hone/checks/tests",\n  files: [\n    "**/__tests__/**/*.{ts,tsx}",\n    "**/*.test.{ts,tsx}",\n  ],\n  ignores: [\n    "**/*.d.ts",\n    "**/*.d.mts",\n    "**/*.d.cts",\n    "**/node_modules/**",\n    "**/dist/**",\n    "**/build/**",\n    "**/coverage/**",\n    "**/.git/**",\n    "vendor/**",\n    "hone.eslint.d.mts",\n    "hone.eslint.checks.d.mts",\n    "packages/web/hone.eslint.d.mts",\n  ],\n  rules: {\n    "hone/authored-class-or-this#class-keyword": "error",\n  },\n}];\n',
          },
          checks: {
            presence: "present",
            text: 'import hone from "../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts", "packages/web/hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n',
          },
          web: {
            presence: "present",
            text: 'import checks from "../../hone.eslint.checks.mjs";\nexport default [...checks,\n{\n  name: "hone/checks/tests",\n  files: [\n    "**/__tests__/**/*.{ts,tsx}",\n    "**/*.test.{ts,tsx}",\n  ],\n  ignores: [\n    "**/*.d.ts",\n    "**/*.d.mts",\n    "**/*.d.cts",\n    "**/node_modules/**",\n    "**/dist/**",\n    "**/build/**",\n    "**/coverage/**",\n    "**/.git/**",\n    "hone.eslint.d.mts",\n    "hone.eslint.checks.d.mts",\n    "packages/web/hone.eslint.d.mts",\n  ],\n  rules: {\n    "hone/authored-class-or-this#class-keyword": "error",\n  },\n}];\n',
          },
        }),
      }),
    }).run({
      ...createScopedRunRequest({ files: [kept], edition: firstEdition.value }),
      trackedPaths: [kept, webConfig],
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: { ...NOTHING_FOUND, projection: "current", slices: [] },
    });
  });
});

describe("createChecksRunnerPorts", () => {
  it("answers which version 1 rule id a check's rule replaced", () => {
    const ports = createChecksRunnerPorts(RUNNER_REQUEST.platform);

    const replaced = ports.readReplacedRuleId({
      ruleSet: TOOL_RULE_SET,
      check: "authored-class-or-this#class-keyword",
      rule: "no-class-authoring",
    });

    expect(replaced).toBe("hone/no-class-authoring");
  });

  it("answers none for a team rule set's check that shares a built-in check's address", () => {
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const ports = createChecksRunnerPorts(RUNNER_REQUEST.platform);

    const replaced = ports.readReplacedRuleId({
      ruleSet: acme,
      check: "authored-class-or-this#class-keyword",
      rule: "no-class-authoring",
    });

    expect(replaced).toBeUndefined();
  });
});

describe("mapBindingsToReplacedRuleIds", () => {
  it("asks its port about a team binding's check with the team's rule set", () => {
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const teamBinding = createEslintBinding({
      binding: {
        ...CLASS_BINDING,
        ruleSet: acme,
        settings: { ...ESLINT_CD_14_PIECE.settings, pluginNamespace: "acme" },
        edition: edition.value,
      },
    });
    assert(teamBinding.outcome === "ok");
    const readReplacedRuleId = vi.fn<ReadReplacedRuleId>().mockReturnValue(undefined);

    const replaced = mapBindingsToReplacedRuleIds({
      eslintBindings: [teamBinding.value],
      readReplacedRuleId,
    });

    expect({ replaced, asked: readReplacedRuleId.mock.calls }).toEqual({
      replaced: [],
      asked: [
        [
          {
            ruleSet: acme,
            check: "authored-class-or-this#class-keyword",
            rule: "no-class-authoring",
          },
        ],
      ],
    });
  });
});

describe("createRequestChecksRunner conform", () => {
  it("lints the cases once for each binding it is given and names each verdict's check", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: [{ caseName: "class", flaggedLines: [1] }] })
      .mockResolvedValueOnce({ outcome: "ok", value: [{ caseName: "class", flaggedLines: [] }] });
    const conformingModules: ModuleLoaderPort = {
      load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          default: {
            rules: {
              "no-class-authoring": { meta: { type: "problem" }, create: () => ({}) },
            },
          },
        },
      }),
    };
    const conformingEslint: EslintPort = { ...eslint, lintSourceCases };
    const runner = createRequestChecksRunner({
      ...RUNNER_REQUEST,
      ports: { ...RUNNER_REQUEST.ports, modules: conformingModules, eslint: conformingEslint },
      projectionFiles,
    });

    const verdicts = await runner.conform({
      bindings: [
        { ...CLASS_BINDING, edition: edition.value },
        {
          ...CLASS_BINDING,
          address: "authored-class-or-this#static-members-only",
          edition: edition.value,
        },
      ],
      cases: [
        { name: "class", source: "class A {}\n", expectedLines: [1], fileName: classFile.value },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [
        { check: "authored-class-or-this#class-keyword", caseName: "class", flaggedLines: [1] },
        {
          check: "authored-class-or-this#static-members-only",
          caseName: "class",
          flaggedLines: [],
        },
      ],
    });
  });
});
