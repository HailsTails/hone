import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type {
  CaseVerdict,
  ProjectionWrite,
} from "../../../../../domain/runner/runner-result-types.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { clauseAddressSchema } from "../../../../discipline-exceptions-folder/clause-address.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { ConfigLookup } from "../config-roots/config-lookup.ts";
import type { PackageScripts } from "../native-exceptions/package-script-scanner.ts";
import type { SuppressionsFile } from "../native-exceptions/suppressions-scanner.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { ProjectionStates } from "../projection/projection-states.ts";
import type { CurrentProjection, ProjectionFiles } from "../projection/projection.ts";
import type { RuleState } from "../toolchain/eslint-config-schema.ts";
import type {
  ConfigFileSearch,
  EslintPort,
  GovernanceInstance,
  IgnoredState,
  LintedFile,
  LintedMessage,
  QueryInstance,
} from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  createEslintRunner,
  type EslintRunnerPorts,
  eslintRunnerOver,
  createVersionOneProjectionPort,
} from "./create-eslint-runner.ts";
import type { EslintRepository } from "./eslint-repository.ts";

const SILENT_BOUNDARY: EslintMajorBoundary = {
  nearestLookup: { flags: [] },
  reportDataOf: () => undefined,
  declarationText: "declare const projection: readonly unknown[];\nexport default projection;\n",
};

const VERSION_ONE_CAUSAL_WHY_CHAIN: VersionOneWhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootCheck:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const REPO_ROOT = "/repo";
const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const ROOTS = [REPO_ROOT, INSTALL_ROOT] as const;
const PIECE_ROOT = "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-14";
const LOOPS_PIECE_ROOT = "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-15";
const PLUGIN_MODULE_PATH =
  "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";
const LOOPS_MODULE_PATH =
  "/repo/node_modules/@hailstails/hone/mechanisms/eslint/CD-15/loops/loops.eslint-plugin.ts";
const RULE_ID = "hone/no-class-authoring";
const LOOPS_RULE_ID = "loops/no-for-of";

const ESLINT = "eslint" as const;
const CLASS_SYNTAX_OBJECT = { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" };
const FOR_OF_OBJECT = { ruleSet: "hone", discipline: "CD-15", clause: "for-of" };

const CLASS_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "cd14/cd14.eslint-plugin.ts",
  rule: "no-class-authoring",
};

const createClassClause = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    address: request.classSyntax,
    anchor: { kind: "keyword", keyword: "class" },
    pieceRoot: PIECE_ROOT,
    clauseSettings: {},
    settings: CLASS_SETTINGS,
  }) satisfies Omit<RunnerClause, "edition">;

const createLoopsClause = (request: { readonly forOf: ClauseAddress }) =>
  ({
    address: request.forOf,
    anchor: { kind: "keyword", keyword: "for" },
    pieceRoot: LOOPS_PIECE_ROOT,
    clauseSettings: {},
    settings: {
      pluginNamespace: "loops",
      pluginModule: "loops/loops.eslint-plugin.ts",
      rule: "no-for-of",
    },
  }) satisfies Omit<RunnerClause, "edition">;

const CLASS_PLUGIN_MODULE = {
  default: { rules: { "no-class-authoring": { meta: { type: "problem" }, create: () => ({}) } } },
};

const LOOPS_PLUGIN_MODULE = {
  default: { rules: { "no-for-of": { meta: { type: "problem" }, create: () => ({}) } } },
};

const PLUGIN_MODULES: Readonly<Record<string, unknown>> = {
  [PLUGIN_MODULE_PATH]: CLASS_PLUGIN_MODULE,
  [LOOPS_MODULE_PATH]: LOOPS_PLUGIN_MODULE,
};

const createAuthorisedFactory = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture mechanisms/eslint/runner/create-eslint-runner.test.ts#FACTORY_LOCATION; not historical authorisation",
    },
    clause: request.classSyntax,
    mechanism: ESLINT,
    reason: "the wrapping factory for the library",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createClauseWide = (request: { readonly classSyntax: ClauseAddress }): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.classSyntax,
  mechanism: ESLINT,
  reason: "Class syntax carved out during migration",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

const ENABLING_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const PACKAGED_ENABLING_PROJECTION = `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

const FACTORY_LOCATION_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const GONE_LOCATION_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "src/gone.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const CLAUSE_WIDE_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/clause-wide-carve-out/CD-14#class-syntax",
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const present = (text: string): CurrentProjection => ({ presence: "present", text });

const ABSENT_PROJECTION: CurrentProjection = { presence: "absent" };

const unreadableProjection = (file: RepoPath): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: { kind: "file-unreadable", file, detail: "EACCES" },
});

const writtenAt = (file: string): Result<ProjectionWrite, RunnerFailure> => ({
  outcome: "ok",
  value: { path: repoPathSchema.parse(file), effect: "written" },
});

const createAnsweringProjectionFiles = (answer: Result<ProjectionStates, RunnerFailure>) => ({
  currentOf: vi.fn<ProjectionFiles["currentOf"]>().mockReturnValue(answer),
  writeAt: vi.fn<ProjectionFiles["writeAt"]>().mockReturnValue(writtenAt("disciplines.eslint.mjs")),
  removeAt: vi
    .fn<ProjectionFiles["removeAt"]>()
    .mockReturnValue({ outcome: "ok", value: undefined }),
});

const createHeldProjectionFiles = (states: ProjectionStates) =>
  createAnsweringProjectionFiles({ outcome: "ok", value: states });

const createRootProjectionFiles = (request: {
  readonly paths: { readonly projectionFile: RepoPath };
  readonly current: CurrentProjection;
}) => createHeldProjectionFiles(new Map([[request.paths.projectionFile, request.current]]));

const LINES_OF_A: Result<readonly string[], RunnerFailure> = {
  outcome: "ok",
  value: ["const a = 1;", "", "  class A {}", ""],
};

const LINES_OF_BOTH_PIECES: Result<readonly string[], RunnerFailure> = {
  outcome: "ok",
  value: ["const a = 1;", "", "  class A {}", "", "  xs.forEach(visit);", ""],
};

const NEAREST_TO_FILE: Result<ConfigLookup, RunnerFailure> = {
  outcome: "ok",
  value: { kind: "nearest-to-file" },
};

const ROOT_CONFIG_LOOKUP: Result<ConfigLookup, RunnerFailure> = {
  outcome: "ok",
  value: { kind: "repository-root", configFile: "/repo/eslint.config.mjs" },
};

const createRepository = ({
  paths,
  ...overrides
}: Partial<EslintRepository> & {
  readonly paths: { readonly projectionFile: RepoPath };
}): EslintRepository => ({
  projectionFiles: createRootProjectionFiles({ paths, current: present(ENABLING_PROJECTION) }),
  configLookup: vi.fn<EslintRepository["configLookup"]>().mockReturnValue("nearest-to-file"),
  teamConfigLookup: vi.fn<EslintRepository["teamConfigLookup"]>().mockReturnValue(NEAREST_TO_FILE),
  folderConfiguration: vi
    .fn<EslintRepository["folderConfiguration"]>()
    .mockReturnValue("configured"),
  packageScriptsAt: vi.fn<EslintRepository["packageScriptsAt"]>(),
  suppressionsAt: vi.fn<EslintRepository["suppressionsAt"]>(),
  sourceLines: vi.fn<EslintRepository["sourceLines"]>().mockReturnValue(LINES_OF_A),
  ...overrides,
});

const createRootRepository = (
  overrides: Partial<EslintRepository> & { readonly paths: { readonly projectionFile: RepoPath } },
): EslintRepository =>
  createRepository({
    configLookup: vi.fn<EslintRepository["configLookup"]>().mockReturnValue("repository-root"),
    teamConfigLookup: vi
      .fn<EslintRepository["teamConfigLookup"]>()
      .mockReturnValue(ROOT_CONFIG_LOOKUP),
    ...overrides,
  });

const createProjectionRepository = (request: {
  readonly paths: { readonly projectionFile: RepoPath };
  readonly text: string;
}): EslintRepository =>
  createRepository({
    paths: request.paths,
    projectionFiles: createRootProjectionFiles({
      paths: request.paths,
      current: present(request.text),
    }),
  });

const scriptsAnswering = (scripts: PackageScripts) =>
  vi.fn<EslintRepository["packageScriptsAt"]>().mockReturnValue({ outcome: "ok", value: scripts });

const suppressionsAnswering = (suppressions: SuppressionsFile) =>
  vi
    .fn<EslintRepository["suppressionsAt"]>()
    .mockReturnValue({ outcome: "ok", value: suppressions });

const SOURCE_INSTALL = vi
  .fn<EslintRunnerPorts["coreInstall"]>()
  .mockReturnValue({ outcome: "ok", value: { form: "source" } });

const modulesOver = (modules: Readonly<Record<string, unknown>>): ModuleLoaderPort => ({
  load: ({ path }) => Promise.resolve({ outcome: "ok", value: modules[path] }),
});

const UNLOADABLE_MODULES: ModuleLoaderPort = {
  load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
    outcome: "failed",
    error: { kind: "module-unloadable", path: PLUGIN_MODULE_PATH, detail: "SyntaxError" },
  }),
};

const queryOver = (request: {
  readonly ignored: Readonly<Record<string, IgnoredState>>;
  readonly states: Readonly<Record<string, RuleState>>;
}): QueryInstance => ({
  ignoredState: ({ file }) => Promise.resolve({ outcome: "ok", value: request.ignored[file] }),
  ruleState: ({ file, ruleId }) =>
    Promise.resolve({ outcome: "ok", value: request.states[`${file} ${ruleId}`] }),
  configFileOf: () => Promise.resolve(CONFIG_UNKNOWN),
});

const failingQuery = (failure: RunnerFailure): QueryInstance => ({
  ignoredState: () => Promise.resolve({ outcome: "failed", error: failure }),
  ruleState: () => Promise.resolve({ outcome: "failed", error: failure }),
  configFileOf: () => Promise.resolve(CONFIG_UNKNOWN),
});

const CONFIG_UNKNOWN: ConfigFileSearch = { kind: "unknown" };

const configFailingQuery = (request: {
  readonly search: ConfigFileSearch;
  readonly detail: string;
}): QueryInstance => ({
  ...failingQuery({ kind: "team-config-unloadable", detail: request.detail }),
  configFileOf: vi.fn<QueryInstance["configFileOf"]>().mockResolvedValue(request.search),
});

const UNEXPECTED_TOKEN = "Unexpected token ';'";

const CHECKED: Readonly<Record<string, IgnoredState>> = {
  "src/a.ts": "checked",
  "src/factory.ts": "checked",
};

const ERROR: RuleState = { state: "configured", severity: 2, options: [] };
const OFF: RuleState = { state: "configured", severity: 0, options: [] };
const ABSENT: RuleState = { state: "rule-absent" };
const IGNORED: RuleState = { state: "file-ignored" };

const IN_EFFECT_QUERY = queryOver({
  ignored: CHECKED,
  states: { [`src/a.ts ${RULE_ID}`]: ERROR, [`src/factory.ts ${RULE_ID}`]: ERROR },
});

const linted = (request: {
  readonly messagesInA: readonly LintedMessage[];
}): readonly LintedFile[] => [
  { filePath: "/repo/src/a.ts", messages: request.messagesInA },
  { filePath: "/repo/src/factory.ts", messages: [] },
];

const MEASURED_CLASS_IN_A = [{ clause: CLASS_SYNTAX_OBJECT, file: "src/a.ts" }];

const MEASURED_CLASS = [
  { clause: CLASS_SYNTAX_OBJECT, file: "src/a.ts" },
  { clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
];

const MEASURED_CLASS_AND_FOR_OF = [
  { clause: CLASS_SYNTAX_OBJECT, file: "src/a.ts" },
  { clause: FOR_OF_OBJECT, file: "src/a.ts" },
  { clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
  { clause: FOR_OF_OBJECT, file: "src/factory.ts" },
];

const lintResolving = (outcome: Result<readonly LintedFile[], RunnerFailure>) =>
  vi.fn<GovernanceInstance["lintFiles"]>().mockResolvedValue(outcome);

const CLASS_MESSAGE: LintedMessage = {
  ruleId: RULE_ID,
  line: 3,
  column: 3,
  message: "class authored",
};

const FOR_OF_MESSAGE: LintedMessage = {
  ruleId: LOOPS_RULE_ID,
  line: 5,
  column: 1,
  message: "for-of loop",
};

const CLEAN_LINT = lintResolving({ outcome: "ok", value: linted({ messagesInA: [] }) });

const HIT_IN_A = {
  clause: CLASS_SYNTAX_OBJECT,
  file: "src/a.ts",
  anchor: { line: 3, column: 2 },
  snippet: "class A {}",
};

const createEslintPort = ({
  query = IN_EFFECT_QUERY,
  lintFiles = CLEAN_LINT,
  lintSourceCases = vi
    .fn<EslintPort["lintSourceCases"]>()
    .mockResolvedValue({ outcome: "ok", value: [] }),
}: {
  readonly query?: QueryInstance;
  readonly lintFiles?: GovernanceInstance["lintFiles"];
  readonly lintSourceCases?: EslintPort["lintSourceCases"];
}): EslintPort => ({
  boundary: SILENT_BOUNDARY,
  reusedRuleSources: {
    readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),

    read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "ok",
      value: { read: vi.fn<ReusedRulePort["read"]>() },
    }),
  },
  createQueryInstance: vi.fn<EslintPort["createQueryInstance"]>().mockReturnValue(query),
  ignoredByConfig: vi.fn<EslintPort["ignoredByConfig"]>(),
  ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
  createGovernanceInstance: vi.fn<EslintPort["createGovernanceInstance"]>().mockReturnValue({
    lintFiles,
  }),
  lintSourceCases,
});

const createRunner = ({
  paths,
  repository = createRepository({ paths }),
  coreInstall = SOURCE_INSTALL,
  modules = modulesOver(PLUGIN_MODULES),
  path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" }),
  eslint = createEslintPort({}),
}: {
  readonly paths: { readonly projectionFile: RepoPath };
  readonly repository?: EslintRepository;
  readonly coreInstall?: EslintRunnerPorts["coreInstall"];
  readonly modules?: ModuleLoaderPort;
  readonly path?: EslintRunnerPorts["path"];
  readonly eslint?: EslintPort;
}) =>
  eslintRunnerOver({
    projectionFile: paths.projectionFile,
    repositoryAt: () => repository,
    coreInstall,
    modules,
    path,
    eslint,
  });

const createRunRequest = (request: {
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly clauses: readonly RunnerClause[];
  readonly records: readonly ExceptionRecord[];
}) => ({
  declaredConfigRoots: [],
  files: [request.paths.fileA, request.paths.factory],
  trackedPaths: [request.paths.fileA, request.paths.factory],
  clauses: request.clauses,
  records: request.records,
});

const createClassRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly edition: Edition;
}) =>
  createRunRequest({
    paths: request.paths,
    clauses: [
      { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
    ],
    records: [],
  });

const createTrackedRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly tracked: string;
  readonly edition: Edition;
}) => ({
  ...createClassRun(request),
  trackedPaths: [repoPathSchema.parse(request.tracked), request.paths.fileA, request.paths.factory],
});

const createTwoClauseRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly forOf: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly edition: Edition;
}) =>
  createRunRequest({
    paths: request.paths,
    clauses: [
      { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
      { ...createLoopsClause({ forOf: request.forOf }), edition: request.edition },
    ],
    records: [],
  });

const TWO_RULES_IN_EFFECT = queryOver({
  ignored: CHECKED,
  states: {
    [`src/a.ts ${RULE_ID}`]: ERROR,
    [`src/factory.ts ${RULE_ID}`]: ERROR,
    [`src/a.ts ${LOOPS_RULE_ID}`]: ERROR,
    [`src/factory.ts ${LOOPS_RULE_ID}`]: ERROR,
  },
});

const SHARED_FOR_OF_RULE_ID = "hone/no-for-of";

const createSharedModuleForOfClause = (request: { readonly forOf: ClauseAddress }) =>
  ({
    address: request.forOf,
    anchor: { kind: "keyword", keyword: "for" },
    pieceRoot: PIECE_ROOT,
    clauseSettings: {},
    settings: { ...CLASS_SETTINGS, rule: "no-for-of" },
  }) satisfies Omit<RunnerClause, "edition">;

const SHARED_PLUGIN_MODULE = {
  default: {
    rules: {
      "no-class-authoring": { meta: { type: "problem" }, create: () => ({}) },
      "no-for-of": { meta: { type: "problem" }, create: () => ({}) },
    },
  },
};

const createSharedModuleRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly forOf: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly edition: Edition;
}) =>
  createRunRequest({
    paths: request.paths,
    clauses: [
      { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
      { ...createSharedModuleForOfClause({ forOf: request.forOf }), edition: request.edition },
    ],
    records: [],
  });

const SHARED_MODULE_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error", "hone/no-for-of": "error" },
  },
];
`;

const SHARED_MODULE_RULES_IN_EFFECT = queryOver({
  ignored: CHECKED,
  states: {
    [`src/a.ts ${RULE_ID}`]: ERROR,
    [`src/factory.ts ${RULE_ID}`]: ERROR,
    [`src/a.ts ${SHARED_FOR_OF_RULE_ID}`]: ERROR,
    [`src/factory.ts ${SHARED_FOR_OF_RULE_ID}`]: ERROR,
  },
});

const inlineMessageInA = (request: {
  readonly messageId: "inline-disable" | "inline-rule-config";
  readonly text: string;
}) =>
  lintResolving({
    outcome: "ok",
    value: linted({
      messagesInA: [
        {
          ruleId: "hone-core/inline-config",
          messageId: request.messageId,
          line: 2,
          column: 1,
          message: request.text,
        },
      ],
    }),
  });

const NOT_INCLUDED = {
  outcome: "ok",
  value: {
    hits: [],
    nativeExceptions: [],
    projection: "not-included",
    slices: [],
    unprojectedFolders: [],
    measured: [],
  },
};

const CLASS_CASE = {
  name: "class",
  source: "class A {}\n",
  expectedLines: [1],
} satisfies Omit<SourceCase, "fileName">;

const CLASS_VERDICTS: Result<readonly CaseVerdict[], RunnerFailure> = {
  outcome: "ok",
  value: [{ caseName: "class", flaggedLines: [1] }],
};

const TWO_PIECE_ADDRESSES = ["CD-14#class-syntax", "CD-15#for-of"] as const;

const HONE_AND_TEAM_CLASS_SYNTAX = ["CD-14#class-syntax", "acme/CD-14#class-syntax"] as const;

const CLASS_RUN_PATHS = ["disciplines.eslint.mjs", "src/a.ts", "src/factory.ts"] as const;

const SCRIPTED_RUN_PATHS = [
  "disciplines.eslint.mjs",
  "src/a.ts",
  "src/factory.ts",
  "package.json",
] as const;

const SUPPRESSED_RUN_PATHS = [
  "disciplines.eslint.mjs",
  "src/a.ts",
  "src/factory.ts",
  "eslint-suppressions.json",
] as const;

const SCRIPTED_AND_SUPPRESSED_RUN_PATHS = [
  "disciplines.eslint.mjs",
  "src/a.ts",
  "src/factory.ts",
  "package.json",
  "eslint-suppressions.json",
] as const;

const PACKAGE_A_RUN_PATHS = [
  "disciplines.eslint.mjs",
  "src/a.ts",
  "src/factory.ts",
  "packages/a/src/a.ts",
  "packages/a/src/factory.ts",
  "packages/a/eslint.config.mjs",
  "packages/a/disciplines.eslint.mjs",
] as const;

const TWO_PACKAGE_RUN_PATHS = [
  "disciplines.eslint.mjs",
  "packages/a/src/factory.ts",
  "packages/b/src/factory.ts",
  "packages/a/eslint.config.mjs",
  "packages/b/eslint.config.mjs",
  "packages/a/disciplines.eslint.mjs",
  "packages/b/disciplines.eslint.mjs",
] as const;

const TEAM_PACKAGE_RUN_PATHS = [
  "team.eslint.mjs",
  "packages/a/src/factory.ts",
  "packages/a/eslint.config.mjs",
  "packages/a/team.eslint.mjs",
] as const;

const EDITION_TWO_SETTINGS = {
  ...CLASS_SETTINGS,
  options: [{ max: 1 }],
  optionsByEdition: { "2": [{ max: 2 }] },
};

const EDITION_TWO_PROJECTION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": ["error",{"max":2}] },
  },
];
`;

describe("eslintRunnerOver", () => {
  it("declares config-override and inline-disable as the kinds its projection carries, since a file record turns the rule off for that file", () => {
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;

    const { projectedKinds } = createRunner({ paths: { projectionFile } });

    expect(projectedKinds).toEqual(["config-override", "inline-disable"]);
  });
});

describe("the governance run, step 1: selected pieces", () => {
  it("loads the plugin module at the piece root joined with its pluginModule", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: CLASS_PLUGIN_MODULE });

    await createRunner({ paths, modules: { load } }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(load.mock.calls).toEqual([[{ path: PLUGIN_MODULE_PATH }]]);
  });

  it("is piece-invalid when two selected clauses share one rule id, building no ESLint instance", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint = createEslintPort({});

    const report = await createRunner({ paths, eslint }).run({
      ...createRunRequest({
        paths,
        clauses: [
          { ...classClause, edition: firstEdition.value },
          { ...classClause, edition: firstEdition.value, address: forOf },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect({
      report,
      queryInstances: vi.mocked(eslint.createQueryInstance).mock.calls,
      governanceInstances: vi.mocked(eslint.createGovernanceInstance).mock.calls,
    }).toEqual({
      report: {
        outcome: "failed",
        error: { kind: "piece-invalid", pieceRoot: expect.any(String), detail: expect.any(String) },
      },
      queryInstances: [],
      governanceInstances: [],
    });
  });

  it("runs two pieces whose rules share one plugin namespace from different modules", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createRunRequest({
        paths,
        clauses: [
          { ...classClause, edition: firstEdition.value },
          {
            ...loopsClause,
            edition: firstEdition.value,
            settings: {
              pluginNamespace: "hone",
              pluginModule: "loops/loops.eslint-plugin.ts",
              rule: "no-for-of",
            },
          },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok" });
  });

  it("is piece-invalid naming a rule two pieces select", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createRunRequest({
        paths,
        clauses: [
          { ...classClause, edition: firstEdition.value },
          {
            ...loopsClause,
            edition: firstEdition.value,
            settings: {
              pluginNamespace: "hone",
              pluginModule: "loops/loops.eslint-plugin.ts",
              rule: "no-class-authoring",
            },
          },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: LOOPS_PIECE_ROOT,
        detail: "the rule hone/no-class-authoring is already selected from another piece",
      },
    });
  });

  it("is piece-invalid naming the piece root when the plugin module cannot be loaded", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths, modules: UNLOADABLE_MODULES }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
    });
  });

  it("is piece-invalid when the plugin module has no default export of rules", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      modules: modulesOver({ [PLUGIN_MODULE_PATH]: { rules: {} } }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
    });
  });

  it("is piece-invalid when the clause's rule is not a key of the plugin's rules", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createRunRequest({
        paths,
        clauses: [
          {
            ...classClause,
            edition: firstEdition.value,
            settings: { ...CLASS_SETTINGS, rule: "no-classes" },
          },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
    });
  });

  it("loads and parses a plugin module shared by two selected clauses once, selecting both clauses", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: SHARED_PLUGIN_MODULE });

    const report = await createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: SHARED_MODULE_PROJECTION }),
      modules: { load },
      eslint: createEslintPort({
        query: SHARED_MODULE_RULES_IN_EFFECT,
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createSharedModuleRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect({ loads: load.mock.calls, report }).toEqual({
      loads: [[{ path: PLUGIN_MODULE_PATH }]],
      report: {
        outcome: "ok",
        value: {
          hits: [HIT_IN_A],
          nativeExceptions: [],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS_AND_FOR_OF,
        },
      },
    });
  });

  it("is piece-invalid naming the piece root of the clause whose rule a shared plugin module lacks", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      modules: modulesOver({ [PLUGIN_MODULE_PATH]: CLASS_PLUGIN_MODULE }),
    }).run({
      ...createSharedModuleRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: "the plugin has no rule named no-for-of",
      },
    });
  });
});

const FILE_IGNORED_WARNING: LintedMessage = {
  ruleId: null,
  line: 0,
  column: 0,
  message: "File ignored because of a matching ignore pattern.",
};

describe("the governance run, the clauses it measured on each file", () => {
  it("names each selected clause as measured on each file the governance lint returned", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("names no clause measured on a file the governance lint returned with a message from no rule, as ESLint's file-ignored warning is", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [FILE_IGNORED_WARNING] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: [{ clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" }],
      },
    });
  });

  it("names no clause measured on a file the governance lint did not return", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: [{ filePath: "/repo/src/factory.ts", messages: [] }],
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: [{ clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" }],
      },
    });
  });
});

describe("the governance run, step 2: the projection's presence and bytes", () => {
  it("is missing with no hits and no native exceptions when the projection file it is handed is absent, building no ESLint instance", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["team.eslint.mjs", "src/a.ts", "src/factory.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint = createEslintPort({
      lintFiles: lintResolving({ outcome: "ok", value: linted({ messagesInA: [CLASS_MESSAGE] }) }),
    });

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        projectionFiles: createRootProjectionFiles({ paths, current: ABSENT_PROJECTION }),
      }),
      eslint,
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect({
      report,
      queryInstances: vi.mocked(eslint.createQueryInstance).mock.calls,
      governanceInstances: vi.mocked(eslint.createGovernanceInstance).mock.calls,
    }).toEqual({
      report: {
        outcome: "ok",
        value: { hits: [], nativeExceptions: [], projection: "missing", slices: [], measured: [] },
      },
      queryInstances: [],
      governanceInstances: [],
    });
  });

  it("is out-of-date for a hand-edited projection and still reports the run's hits", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({
        paths,
        text: `// hand edited
import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`,
      }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [HIT_IN_A],
        nativeExceptions: [],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("is out-of-date when the projection lacks the block of a record the run was given", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { projection: "out-of-date" },
    });
  });

  it("reads the projection at the file it is handed, passing on that it cannot be read", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["team.eslint.mjs", "src/a.ts", "src/factory.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createAnsweringProjectionFiles(
      unreadableProjection(paths.projectionFile),
    );

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(report).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "team.eslint.mjs", detail: "EACCES" },
    });
    expect(projectionFiles.currentOf).toHaveBeenCalledExactlyOnceWith({
      files: [paths.projectionFile],
    });
  });
});

const ROOT_CONFIG: ConfigFileSearch = { kind: "found", path: "/repo/eslint.config.mjs" };
const BROKEN_FIXTURE_CONFIG: ConfigFileSearch = {
  kind: "found",
  path: "/repo/fixtures/bad/eslint.config.mjs",
};

const FILE_CHECKED: Result<IgnoredState, RunnerFailure> = { outcome: "ok", value: "checked" };
const FILE_IGNORED: Result<IgnoredState, RunnerFailure> = { outcome: "ok", value: "ignored" };
const CONFIG_UNLOADABLE: Result<IgnoredState, RunnerFailure> = {
  outcome: "failed",
  error: { kind: "team-config-unloadable", detail: UNEXPECTED_TOKEN },
};

const lookupQuery = (request: {
  readonly ignored: Readonly<Record<string, Result<IgnoredState, RunnerFailure>>>;
  readonly configs: Readonly<Record<string, ConfigFileSearch>>;
}): QueryInstance => ({
  ignoredState: ({ file }) => Promise.resolve(request.ignored[file]),
  ruleState: () => Promise.resolve({ outcome: "ok", value: ERROR }),
  configFileOf: ({ file }) => Promise.resolve(request.configs[file]),
});

const createAskingEslintPort = (request: {
  readonly query: QueryInstance;
  readonly ignoredByConfig: EslintPort["ignoredByConfig"];
}): EslintPort => ({
  ...createEslintPort({
    query: request.query,
    lintFiles: lintResolving({
      outcome: "ok",
      value: [{ filePath: "/repo/src/a.ts", messages: [] }],
    }),
  }),
  ignoredByConfig: request.ignoredByConfig,
});

const createFileRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly files: readonly RepoPath[];
  readonly edition: Edition;
}) => ({
  ...createClassRun(request),
  files: request.files,
  trackedPaths: request.files,
});

const TEAM_WITH_BROKEN_FIXTURE = lookupQuery({
  ignored: {
    "src/a.ts": FILE_CHECKED,
    "fixtures/bad/b.ts": CONFIG_UNLOADABLE,
    "fixtures/bad/c.ts": CONFIG_UNLOADABLE,
  },
  configs: {
    "fixtures/bad/b.ts": BROKEN_FIXTURE_CONFIG,
    "fixtures/bad/c.ts": BROKEN_FIXTURE_CONFIG,
    "fixtures/bad": ROOT_CONFIG,
  },
});

const ROOT_ASKED = { configFile: "/repo/eslint.config.mjs", cwd: "/repo" };

describe("the governance run, step 3: a broken nested ESLint config in a folder the root config ignores", () => {
  it("reports the file as an ignore native exception, the way the team's ESLint never loads that config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "fixtures/bad/b.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, fixtureB] = built.value;
    const paths = { projectionFile, fileA, factory, fixtureB };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_IGNORED);

    const report = await createRunner({
      paths,
      eslint: createAskingEslintPort({ query: TEAM_WITH_BROKEN_FIXTURE, ignoredByConfig }),
    }).run({
      ...createFileRun({
        classSyntax: classSyntax.value,
        paths,
        files: [paths.fileA, paths.fixtureB],
        edition: firstEdition.value,
      }),
      repoRoot,
      installRoot,
    });

    expect({ report, asked: ignoredByConfig.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [
            { kind: "ignore", clause: CLASS_SYNTAX_OBJECT, file: "fixtures/bad/b.ts" },
          ],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS_IN_A,
        },
      },
      asked: [
        [{ ...ROOT_ASKED, path: "fixtures/bad/hone-folder-probe" }],
        [{ ...ROOT_ASKED, path: "fixtures/bad/b.ts" }],
      ],
    });
  });

  it("asks the root config about the broken config's folder once for every file under it", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "fixtures/bad/b.ts",
        "fixtures/bad/c.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, fixtureB, fixtureC] = built.value;
    const paths = { projectionFile, fileA, factory, fixtureB, fixtureC };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_IGNORED);

    await createRunner({
      paths,
      eslint: createAskingEslintPort({ query: TEAM_WITH_BROKEN_FIXTURE, ignoredByConfig }),
    }).run({
      ...createFileRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        files: [paths.fileA, paths.fixtureB, paths.fixtureC],
      }),
      repoRoot,
      installRoot,
    });

    expect(ignoredByConfig.mock.calls).toEqual([
      [{ ...ROOT_ASKED, path: "fixtures/bad/hone-folder-probe" }],
      [{ ...ROOT_ASKED, path: "fixtures/bad/b.ts" }],
      [{ ...ROOT_ASKED, path: "fixtures/bad/c.ts" }],
    ]);
  });
});

describe("the governance run, step 3: a broken ESLint config the team's ESLint does load", () => {
  it("stays team-config-unloadable, asking for the fix first, when the root config does not ignore the folder", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "fixtures/bad/b.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, fixtureB] = built.value;
    const paths = { projectionFile, fileA, factory, fixtureB };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_CHECKED);

    const run = createRunner({
      paths,
      eslint: createAskingEslintPort({ query: TEAM_WITH_BROKEN_FIXTURE, ignoredByConfig }),
    }).run({
      ...createFileRun({
        classSyntax: classSyntax.value,
        paths,
        files: [paths.fileA, paths.fixtureB],
        edition: firstEdition.value,
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "fixtures/bad/eslint.config.mjs, the ESLint config for fixtures/bad/b.ts, failed to load: Unexpected token ';'. Fix that config. Only if fixtures/bad holds nothing Hone should check, add it to exclude in disciplines.json instead.",
      },
    });
  });

  it("asks no governing config when the config that failed to load is the repository root's", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const team: QueryInstance = {
      ...lookupQuery({
        ignored: { "src/a.ts": CONFIG_UNLOADABLE, "src/factory.ts": CONFIG_UNLOADABLE },
        configs: {},
      }),
      configFileOf: vi.fn<QueryInstance["configFileOf"]>().mockResolvedValue(ROOT_CONFIG),
    };
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>();

    await createRunner({
      paths,
      eslint: createAskingEslintPort({ query: team, ignoredByConfig }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect({
      asked: ignoredByConfig.mock.calls,
      lookups: vi.mocked(team.configFileOf).mock.calls,
    }).toEqual({
      asked: [],
      lookups: [[{ file: "src/a.ts" }], [{ file: "src/factory.ts" }]],
    });
  });
});
describe("the governance run, step 3: the projection in effect", () => {
  it("builds the query instance on the repository root", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint = createEslintPort({});

    await createRunner({ paths, eslint }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(vi.mocked(eslint.createQueryInstance).mock.calls).toEqual([[{ repoRoot: "/repo" }]]);
  });

  it("names the file whose ESLint config failed to load when ESLint cannot say which config it was", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: configFailingQuery({ search: CONFIG_UNKNOWN, detail: UNEXPECTED_TOKEN }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "the ESLint config for src/a.ts failed to load: Unexpected token ';'. Fix that config.",
      },
    });
  });

  it("leads with fixing a nested ESLint config that failed to load, and offers exclude only for a folder holding nothing Hone should check", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const query = configFailingQuery({
      search: { kind: "found", path: "/repo/fixtures/broken/eslint.config.mjs" },
      detail: UNEXPECTED_TOKEN,
    });

    const run = createRunner({ paths, eslint: createEslintPort({ query }) }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "fixtures/broken/eslint.config.mjs, the ESLint config for src/a.ts, failed to load: Unexpected token ';'. Fix that config. Only if fixtures/broken holds nothing Hone should check, add it to exclude in disciplines.json instead.",
      },
    });
    expect(query.configFileOf).toHaveBeenCalledWith({ file: "src/a.ts" });
  });

  it("asks only for a fix when the config that failed to load is the repository root's", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: configFailingQuery({
          search: { kind: "found", path: "/repo/eslint.config.mjs" },
          detail: UNEXPECTED_TOKEN,
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "eslint.config.mjs, the ESLint config for src/a.ts, failed to load: Unexpected token ';'. Fix that config.",
      },
    });
  });

  it("does not repeat the full stop of an ESLint message that ends in one", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: configFailingQuery({
          search: { kind: "found", path: "/repo/eslint.config.mjs" },
          detail: "Config file is not an array.",
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "eslint.config.mjs, the ESLint config for src/a.ts, failed to load: Config file is not an array. Fix that config.",
      },
    });
  });

  it("asks for a config that spreads the projection when no ESLint config applies to the file at all", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: configFailingQuery({
          search: { kind: "none" },
          detail: "Could not find config file.",
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail:
          "no eslint.config.* applies to src/a.ts. Create one at the repository root that spreads disciplines.eslint.mjs last, as ADOPTING.md step 4a shows.",
      },
    });
  });
  it("passes plugin-conflict through from the query instance", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: failingQuery({ kind: "plugin-conflict", detail: 'Cannot redefine plugin "hone"' }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "plugin-conflict", detail: 'Cannot redefine plugin "hone"' },
    });
  });

  it("passes runner-invalid-output through for a resolved configuration the query refuses", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: failingQuery({ kind: "runner-invalid-output", detail: "rules: expected array" }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: "rules: expected array" },
    });
  });

  it("is not-included with no hits and no native exceptions when the selected rule is absent on every checked file", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ABSENT,
            ["src/factory.ts hone/no-class-authoring"]: ABSENT,
          },
        }),
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });

  it("holds direction one with the selected rule at severity 0 everywhere and no records", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: OFF,
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { projection: "current" } });
  });

  it("holds direction one when the selected rule is configured on one checked file only", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: ABSENT,
          },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { projection: "current" } });
  });

  it("is not-included when the selected rule is configured only where every file is ignored or the rule absent", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: { "src/a.ts": "ignored", "src/factory.ts": "checked" },
          states: {
            ["src/a.ts hone/no-class-authoring"]: IGNORED,
            ["src/factory.ts hone/no-class-authoring"]: ABSENT,
          },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });

  it("is not-included when a later team block sets an authorised location's file back to error", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: FACTORY_LOCATION_PROJECTION }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });

  it("holds direction two when the authorised location's file is at severity 0", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: FACTORY_LOCATION_PROJECTION }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { projection: "current" } });
  });

  it("is not-included when a file carve-out's file is not at severity 0", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [
          {
            kind: "file-carve-out",
            clause: classSyntax.value,
            mechanism: ESLINT,
            reason: "Inherited class awaiting paydown",
            whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
            file: paths.factory,
          },
        ],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });

  it("holds direction two for a clause-wide carve-out at severity 0 on every checked file", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const clauseWide = createClauseWide({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: CLAUSE_WIDE_PROJECTION }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: OFF,
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [clauseWide],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { projection: "current" } });
  });

  it("is not-included for a clause-wide carve-out when one checked file is at severity 2", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const clauseWide = createClauseWide({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: CLAUSE_WIDE_PROJECTION }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: OFF,
            ["src/factory.ts hone/no-class-authoring"]: ERROR,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [clauseWide],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });

  it("does not check a record whose file is not among the files under check", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "src/a.ts", "src/factory.ts", "src/gone.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, gone] = built.value;
    const paths = { projectionFile, fileA, factory, gone };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: GONE_LOCATION_PROJECTION }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [
          {
            kind: "authorised-location",
            provenance: {
              kind: "existing-authorisation",
              source:
                "fictional unit fixture mechanisms/eslint/runner/create-eslint-runner.test.ts#GONE_LOCATION; not historical authorisation",
            },
            clause: classSyntax.value,
            mechanism: ESLINT,
            reason: "the wrapping factory for the library",
            file: paths.gone,
          },
        ],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { projection: "current" } });
  });
});

describe("the governance run, step 4: the governance instance", () => {
  it("builds one governance instance on the repository root with the parsed plugin under its namespace and the selected rule ids", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint = createEslintPort({});

    await createRunner({ paths, eslint }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(vi.mocked(eslint.createGovernanceInstance).mock.calls).toEqual([
      [
        {
          repoRoot: "/repo",
          plugins: {
            hone: expect.objectContaining({
              rules: expect.objectContaining({ "no-class-authoring": expect.anything() }),
            }),
          },
          rules: [{ ruleId: RULE_ID, options: [] }],
        },
      ],
    ]);
  });

  it("hands the governance instance each selected rule with the options its piece settings declare", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint = createEslintPort({});

    await createRunner({ paths, eslint }).run({
      ...createRunRequest({
        paths,
        clauses: [
          {
            ...classClause,
            edition: firstEdition.value,
            settings: { ...CLASS_SETTINGS, options: [{ max: 2 }] },
          },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect(vi.mocked(eslint.createGovernanceInstance).mock.calls).toEqual([
      [expect.objectContaining({ rules: [{ ruleId: RULE_ID, options: [{ max: 2 }] }] })],
    ]);
  });

  it("lints every path in files once", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = lintResolving({ outcome: "ok", value: linted({ messagesInA: [] }) });

    await createRunner({ paths, eslint: createEslintPort({ lintFiles }) }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(lintFiles.mock.calls).toEqual([[{ files: ["src/a.ts", "src/factory.ts"] }]]);
  });

  it("passes tool-failed through from the lint", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "failed",
          error: { kind: "tool-failed", detail: "visitor is not a function" },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: "visitor is not a function" },
    });
  });
});

describe("the governance run, step 5: messages", () => {
  it("reports a selected rule's message as a hit on the file's repo path at its line and column minus one", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [HIT_IN_A],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("maps each message back to its clause by rule id across two pieces", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: {
        ...createProjectionRepository({ paths, text: "export default [];\n" }),
        sourceLines: vi.fn<EslintRepository["sourceLines"]>().mockReturnValue(LINES_OF_BOTH_PIECES),
      },
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: ERROR,
            ["src/a.ts loops/no-for-of"]: ERROR,
            ["src/factory.ts loops/no-for-of"]: ERROR,
          },
        }),
        lintFiles: lintResolving({
          outcome: "ok",
          value: [
            { filePath: "/repo/src/a.ts", messages: [CLASS_MESSAGE] },
            { filePath: "/repo/src/factory.ts", messages: [FOR_OF_MESSAGE] },
          ],
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [
          HIT_IN_A,
          {
            clause: FOR_OF_OBJECT,
            file: "src/factory.ts",
            anchor: { line: 5, column: 0 },
            snippet: "xs.forEach(visit);",
          },
        ],
        nativeExceptions: [],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });

  it("reports no hit for a message of a rule no clause selected", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [{ ruleId: "no-console", line: 2, column: 1, message: "console" }],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("is file-unparseable for a file ESLint could not parse", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [
              {
                ruleId: null,
                line: 1,
                column: 7,
                message: "Parsing error: '{' expected.",
                fatal: true,
              },
            ],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file: "src/a.ts",
        detail: expect.stringContaining("Parsing error"),
      },
    });
  });

  it("cuts each hit's snippet from its own line of the file's source", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const sourceLines = vi
      .fn<EslintRepository["sourceLines"]>()
      .mockReturnValue({ outcome: "ok", value: ["first;", "  second;", "    third;", ""] });

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, sourceLines }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [
              { ...CLASS_MESSAGE, line: 1 },
              { ...CLASS_MESSAGE, line: 2 },
              { ...CLASS_MESSAGE, line: 3 },
            ],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect({ report, read: sourceLines.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [
            { ...HIT_IN_A, anchor: { line: 1, column: 2 }, snippet: "first;" },
            { ...HIT_IN_A, anchor: { line: 2, column: 2 }, snippet: "second;" },
            { ...HIT_IN_A, anchor: { line: 3, column: 2 }, snippet: "third;" },
          ],
          nativeExceptions: [],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
      read: [[{ file: "src/a.ts" }]],
    });
  });

  it("starts the snippet of a line longer than the snippet limit at the finding's column, so a bundled line shows the flagged code, marked as cut at its start", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        sourceLines: vi.fn<EslintRepository["sourceLines"]>().mockReturnValue({
          outcome: "ok",
          value: [
            "  var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;class Flagged {}",
            "",
          ],
        }),
      }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [{ ...CLASS_MESSAGE, line: 1, column: 203 }] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [{ ...HIT_IN_A, anchor: { line: 1, column: 202 }, snippet: "…class Flagged {}" }],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("passes on that a linted source file with a hit cannot be read", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        sourceLines: vi.fn<EslintRepository["sourceLines"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "file-unreadable", file: paths.fileA, detail: "EACCES" },
        }),
      }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE, CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "src/a.ts", detail: "EACCES" },
    });
  });

  it("reports an inline-disable message as an inline-disable native exception for the clause", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [
              {
                ruleId: "hone-core/inline-config",
                messageId: "inline-disable",
                line: 4,
                column: 1,
                message: "// eslint-disable-next-line hone/no-class-authoring",
              },
            ],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 4,
            text: "// eslint-disable-next-line hone/no-class-authoring",
            reach: "one-clause",
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("reports an inline-rule-config message as an inline-rule-config native exception for the clause", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [
              {
                ruleId: "hone-core/inline-config",
                messageId: "inline-rule-config",
                line: 1,
                column: 1,
                message: '/* eslint hone/no-class-authoring: "off" */',
              },
            ],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-rule-config",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 1,
            text: '/* eslint hone/no-class-authoring: "off" */',
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("is tool-failed naming the file for an inline-config-unreadable message", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({
            messagesInA: [
              {
                ruleId: "hone-core/inline-config",
                messageId: "inline-config-unreadable",
                line: 1,
                column: 1,
                message: "inline configuration comments could not be read",
              },
            ],
          }),
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: expect.stringContaining("src/a.ts") },
    });
  });
});

describe("conform", () => {
  it("lints the cases in the piece root with the piece's parsed plugin, namespace and rule, and returns their verdicts", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = await createRunner({
      paths,
      eslint: createEslintPort({ lintSourceCases }),
    }).conform({
      clause: { ...classClause, edition: firstEdition.value },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    expect({ verdicts, lints: lintSourceCases.mock.calls }).toEqual({
      verdicts: CLASS_VERDICTS,
      lints: [
        [
          expect.objectContaining({
            cwd: PIECE_ROOT,
            plugin: expect.objectContaining({
              rules: expect.objectContaining({ "no-class-authoring": expect.anything() }),
            }),
            pluginNamespace: "hone",
            rule: "no-class-authoring",
            cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
          }),
        ],
      ],
    });
  });

  it("lints the cases with the options the piece settings declare", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    await createRunner({ paths, eslint: createEslintPort({ lintSourceCases }) }).conform({
      clause: {
        ...classClause,
        edition: firstEdition.value,
        settings: { ...CLASS_SETTINGS, options: ["always"] },
      },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    expect(lintSourceCases.mock.calls).toEqual([
      [expect.objectContaining({ options: ["always"] })],
    ]);
  });

  it("passes runner-invalid-output naming a case through from the case lint", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: Result<readonly CaseVerdict[], RunnerFailure> = {
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: "case class: Parsing error: '{' expected." },
    };

    const verdicts = createRunner({
      paths,
      eslint: createEslintPort({
        lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>().mockResolvedValue(failure),
      }),
    }).conform({
      clause: { ...classClause, edition: firstEdition.value },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    await expect(verdicts).resolves.toEqual(failure);
  });

  it("is piece-invalid without linting when the plugin module cannot be loaded", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = await createRunner({
      paths,
      modules: UNLOADABLE_MODULES,
      eslint: createEslintPort({ lintSourceCases }),
    }).conform({
      clause: { ...classClause, edition: firstEdition.value },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    expect({ verdicts, lints: lintSourceCases.mock.calls }).toEqual({
      verdicts: {
        outcome: "failed",
        error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
      },
      lints: [],
    });
  });

  it("is piece-invalid without linting when the clause's rule is not in the plugin", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = await createRunner({
      paths,
      eslint: createEslintPort({ lintSourceCases }),
    }).conform({
      clause: {
        ...classClause,
        edition: firstEdition.value,
        settings: { ...CLASS_SETTINGS, rule: "no-classes" },
      },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    expect({ verdicts, lints: lintSourceCases.mock.calls }).toEqual({
      verdicts: {
        outcome: "failed",
        error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
      },
      lints: [],
    });
  });
});

const createProjectRequest = (request: {
  readonly classSyntax: ClauseAddress;
  readonly trackedPaths: readonly RepoPath[];
  readonly records: readonly ExceptionRecord[];
  readonly edition: Edition;
}) => ({
  declaredConfigRoots: [],
  trackedPaths: request.trackedPaths,
  clauses: [
    { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
  ],
  records: request.records,
});

describe("project", () => {
  it("uses the edition two options in both the governed rule and the projection", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const clause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: secondEdition.value,
      settings: EDITION_TWO_SETTINGS,
    };
    const projectionFiles = createRootProjectionFiles({ paths, current: ABSENT_PROJECTION });
    const eslint = createEslintPort({});

    const run = await createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: EDITION_TWO_PROJECTION }),
      eslint,
    }).run({
      ...createRunRequest({ paths, clauses: [clause], records: [] }),
      repoRoot,
      installRoot,
    });
    const reprojected = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
    }).project({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [clause],
      records: [],
    });

    expect(run).toMatchObject({ outcome: "ok", value: { projection: "current" } });
    expect(vi.mocked(eslint.createGovernanceInstance).mock.calls).toEqual([
      [expect.objectContaining({ rules: [{ ruleId: RULE_ID, options: [{ max: 2 }] }] })],
    ]);
    expect(reprojected).toEqual({
      outcome: "ok",
      value: [{ path: "disciplines.eslint.mjs", effect: "written" }],
    });
    expect(projectionFiles.writeAt.mock.calls).toEqual([
      [{ file: paths.projectionFile, text: EDITION_TWO_PROJECTION }],
    ]);
  });

  it("writes the projection generated from the clauses and records to disciplines.eslint.mjs at the repository root", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "src/factory.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, factory] = built.value;
    const paths = { projectionFile, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createRootProjectionFiles({ paths, current: ABSENT_PROJECTION });

    const write = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    expect({ write, fileWrites: projectionFiles.writeAt.mock.calls }).toEqual({
      write: { outcome: "ok", value: [{ path: "disciplines.eslint.mjs", effect: "written" }] },
      fileWrites: [[{ file: paths.projectionFile, text: FACTORY_LOCATION_PROJECTION }]],
    });
  });

  it("imports a shipped piece of a packaged core install by the package name the core install gives", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const paths = { projectionFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createRootProjectionFiles({ paths, current: ABSENT_PROJECTION });
    const coreInstall = vi.fn<EslintRunnerPorts["coreInstall"]>().mockReturnValue({
      outcome: "ok",
      value: { form: "package", root: installRoot, name: "@hailstails/hone" },
    });

    await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
      coreInstall,
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect({
      asked: coreInstall.mock.calls,
      fileWrites: projectionFiles.writeAt.mock.calls,
    }).toEqual({
      asked: [[{ installRoot }]],
      fileWrites: [[{ file: paths.projectionFile, text: PACKAGED_ENABLING_PROJECTION }]],
    });
  });

  it("passes on that the core install cannot be named, writing nothing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const paths = { projectionFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createRootProjectionFiles({ paths, current: ABSENT_PROJECTION });
    const failure: Result<never, RunnerFailure> = {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail:
          "the core install's /repo/node_modules/@hailstails/hone/package.json names no package",
      },
    };

    const write = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
      coreInstall: vi.fn<EslintRunnerPorts["coreInstall"]>().mockReturnValue(failure),
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect({ write, fileWrites: projectionFiles.writeAt.mock.calls }).toEqual({
      write: failure,
      fileWrites: [],
    });
  });
});

describe("native exceptions: ignores and configuration overrides over files", () => {
  it("reports an ignored file as one ignore per selected clause", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: "export default [];\n" }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: { "src/a.ts": "checked", "src/factory.ts": "ignored" },
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: IGNORED,
            ["src/a.ts loops/no-for-of"]: ERROR,
            ["src/factory.ts loops/no-for-of"]: IGNORED,
          },
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          { kind: "ignore", clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
          { kind: "ignore", clause: FOR_OF_OBJECT, file: "src/factory.ts" },
        ],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });

  it("reports a checked file where the selected rule is absent as a config-override", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: ABSENT,
          },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          { kind: "config-override", clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("reports a checked file where the selected rule is a warning as a config-override", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: {
              state: "configured",
              severity: 1,
              options: [],
            },
          },
        }),
      }),
    }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          { kind: "config-override", clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("reports no config-override on a file a record projects off, since that off is the projection's own", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: FACTORY_LOCATION_PROJECTION }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: ERROR,
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("reports a config-override on a file no record holds, beside a file a record projects off", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: FACTORY_LOCATION_PROJECTION }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: CHECKED,
          states: {
            ["src/a.ts hone/no-class-authoring"]: { state: "configured", severity: 1, options: [] },
            ["src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }],
        records: [{ ...authorisedFactory, file: paths.factory }],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          { kind: "config-override", clause: CLASS_SYNTAX_OBJECT, file: "src/a.ts" },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });
});

describe("native exceptions: suppression files over tracked paths", () => {
  it("reports an entry for a selected rule in the root eslint-suppressions.json", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const suppressionsAt = suppressionsAnswering({
      "src/a.ts": { [RULE_ID]: { count: 1 } },
    });

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, suppressionsAt }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "eslint-suppressions.json",
      }),
      repoRoot,
      installRoot,
    });

    expect({ report, read: suppressionsAt.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [
            {
              kind: "suppression-entry",
              clause: CLASS_SYNTAX_OBJECT,
              file: "src/a.ts",
              location: "eslint-suppressions.json",
            },
          ],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
      read: [[{ location: "eslint-suppressions.json" }]],
    });
  });

  it("resolves a nested eslint-suppressions.json's keys against its own directory", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        suppressionsAt: suppressionsAnswering({
          "src/x.ts": { "hone/no-class-authoring": { count: 2 } },
        }),
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "packages/a/eslint-suppressions.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "suppression-entry",
            clause: CLASS_SYNTAX_OBJECT,
            file: "packages/a/src/x.ts",
            location: "packages/a/eslint-suppressions.json",
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("passes on a suppressions file that cannot be read as suppressions", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: Result<never, RunnerFailure> = {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: "eslint-suppressions.json: Unexpected end of JSON input",
      },
    };

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        suppressionsAt: vi.fn<EslintRepository["suppressionsAt"]>().mockReturnValue(failure),
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "eslint-suppressions.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(failure);
  });
});

describe("native exceptions: package.json scripts over tracked paths", () => {
  it("reports a dormant --rule in a lint script as a command-line-option at the declaring package.json", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: scriptsAnswering({ lint: `eslint --rule '${RULE_ID}: off' src` }),
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "package.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "command-line-option",
            clause: CLASS_SYNTAX_OBJECT,
            location: "package.json",
            script: "lint",
            option: "--rule hone/no-class-authoring: off",
            cause: { kind: "weakens-run" },
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("reads a script's --suppressions-location file and reports its entries at that location", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const packageScriptsAt = scriptsAnswering({
      lint: "eslint --suppressions-location ci/lint-suppressions.json src",
    });
    const suppressionsAt = suppressionsAnswering({
      "src/a.ts": { [RULE_ID]: { count: 1 } },
    });

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, packageScriptsAt, suppressionsAt }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "package.json",
      }),
      repoRoot,
      installRoot,
    });

    expect({
      report,
      scripts: packageScriptsAt.mock.calls,
      suppressions: suppressionsAt.mock.calls,
    }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [
            {
              kind: "suppression-entry",
              clause: CLASS_SYNTAX_OBJECT,
              file: "src/a.ts",
              location: "ci/lint-suppressions.json",
            },
          ],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
      scripts: [[{ packagePath: "package.json" }]],
      suppressions: [[{ location: "ci/lint-suppressions.json" }]],
    });
  });

  it("resolves a nested package.json's suppressions location and its keys against that package's directory", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const suppressionsAt = suppressionsAnswering({
      "src/x.ts": { "hone/no-class-authoring": { count: 1 } },
    });

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: scriptsAnswering({
          lint: "eslint --suppressions-location=ci/s.json src",
        }),
        suppressionsAt,
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "packages/a/package.json",
      }),
      repoRoot,
      installRoot,
    });

    expect({ report, suppressions: suppressionsAt.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [
            {
              kind: "suppression-entry",
              clause: CLASS_SYNTAX_OBJECT,
              file: "packages/a/src/x.ts",
              location: "packages/a/ci/s.json",
            },
          ],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
      suppressions: [[{ location: "packages/a/ci/s.json" }]],
    });
  });

  it("reports a script naming eslint whose quotes do not pair as an unreadable command-line-option, and passes over one that names no eslint", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: scriptsAnswering({ say: "echo don't stop", lint: "eslint 'src" }),
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "package.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "command-line-option",
            clause: CLASS_SYNTAX_OBJECT,
            location: "package.json",
            script: "lint",
            option: "eslint 'src",
            cause: { kind: "unreadable", command: "eslint" },
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("passes on that a tracked package.json cannot be read", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: SCRIPTED_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageJson] = built.value;
    const paths = { projectionFile, fileA, factory, packageJson };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: Result<never, RunnerFailure> = {
      outcome: "failed",
      error: { kind: "file-unreadable", file: paths.packageJson, detail: "EACCES" },
    };

    const run = createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: vi.fn<EslintRepository["packageScriptsAt"]>().mockReturnValue(failure),
      }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "package.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(failure);
  });

  it("reads no tracked path whose name only ends in package.json", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const packageScriptsAt = vi.fn<EslintRepository["packageScriptsAt"]>();

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, packageScriptsAt }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "docs/my-package.json",
      }),
      repoRoot,
      installRoot,
    });

    expect({ report, read: packageScriptsAt.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
      read: [],
    });
  });
});

const ESLINT_IGNORING_NOTHING: EslintPort = {
  ...createEslintPort({}),
  ignoredByPatterns: vi
    .fn<EslintPort["ignoredByPatterns"]>()
    .mockResolvedValue({ outcome: "ok", value: ["checked", "checked"] }),
};

describe("native exceptions: lint-script options whose effect the script's own folder does not settle", () => {
  it.each([
    {
      location: "package.json",
      script: "cd src && eslint --ignore-pattern 'legacy/**' .",
      option: "--ignore-pattern legacy/**",
    },
    {
      location: "package.json",
      script: 'eslint --ignore-pattern "$LEGACY" .',
      option: "--ignore-pattern $LEGACY",
    },
    {
      location: "tools/package.json",
      script: "cd .. && eslint --ignore-pattern 'src/legacy/**' .",
      option: "--ignore-pattern src/legacy/**",
    },
    {
      location: "tools/package.json",
      script: "eslint -c weak.config.mjs ..",
      option: "-c weak.config.mjs",
    },
    {
      location: "package.json",
      script: "(cd src && eslint --ignore-pattern 'legacy/**' .)",
      option: "--ignore-pattern legacy/**",
    },
    {
      location: "package.json",
      script: "env --chdir=src eslint --ignore-pattern 'legacy/**' .",
      option: "--ignore-pattern legacy/**",
    },
  ])(
    "reports $option in $location's script $script as weakening the run",
    async ({ location, script, option }) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const run = createRunner({
        paths,
        eslint: ESLINT_IGNORING_NOTHING,
        repository: createRepository({
          paths,
          packageScriptsAt: scriptsAnswering({ lint: script }),
        }),
      }).run({
        ...createTrackedRun({
          classSyntax: classSyntax.value,
          paths,
          edition: firstEdition.value,
          tracked: location,
        }),
        repoRoot,
        installRoot,
      });

      await expect(run).resolves.toMatchObject({
        outcome: "ok",
        value: {
          nativeExceptions: [
            {
              kind: "command-line-option",
              clause: CLASS_SYNTAX_OBJECT,
              location,
              script: "lint",
              option,
            },
          ],
        },
      });
    },
  );
});

describe("native exceptions: why a lint-script option is reported", () => {
  it.each([
    {
      script: "tsc && TIMING=1 eslint -c eslint.config.mjs .",
      option: "-c eslint.config.mjs",
      cause: {
        kind: "after-another-command",
        command: "eslint",
        invocation: "TIMING=1 eslint -c eslint.config.mjs .",
      },
    },
    {
      script: "env --chdir=src eslint --ignore-pattern 'legacy/**' .",
      option: "--ignore-pattern legacy/**",
      cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
    },
    {
      script: "tsc && eslint --rule 'hone/no-class-authoring: off' .",
      option: "--rule hone/no-class-authoring: off",
      cause: { kind: "weakens-run" },
    },
    {
      script: 'eslint --ignore-pattern "$LEGACY" .',
      option: "--ignore-pattern $LEGACY",
      cause: { kind: "weakens-run" },
    },
  ])(
    "reports $option in $script with the cause the report names",
    async ({ script, option, cause }) => {
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const run = createRunner({
        paths,
        eslint: ESLINT_IGNORING_NOTHING,
        repository: createRepository({
          paths,
          packageScriptsAt: scriptsAnswering({ lint: script }),
        }),
      }).run({
        ...createTrackedRun({
          classSyntax: classSyntax.value,
          paths,
          edition: firstEdition.value,
          tracked: "package.json",
        }),
        repoRoot,
        installRoot,
      });

      await expect(run).resolves.toMatchObject({
        outcome: "ok",
        value: {
          nativeExceptions: [
            {
              kind: "command-line-option",
              location: "package.json",
              script: "lint",
              option,
              cause,
            },
          ],
        },
      });
    },
  );
});

describe("native exceptions: lint-script options a plain invocation settles", () => {
  it.each([
    "eslint --ignore-pattern dist --cache .",
    "pnpm exec eslint --ignore-pattern dist --cache .",
    "npx eslint --ignore-pattern dist --cache .",
    "cross-env NODE_OPTIONS=--max-old-space-size=4096 eslint --ignore-pattern dist --cache .",
  ])("reports nothing for %s when the pattern ignores no checked file", async (script) => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: ESLINT_IGNORING_NOTHING,
      repository: createRepository({ paths, packageScriptsAt: scriptsAnswering({ lint: script }) }),
    }).run({
      ...createTrackedRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        tracked: "package.json",
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok", value: { nativeExceptions: [] } });
  });
});

describe("native exceptions: inline directives with several selected clauses", () => {
  it("reports a disable naming one selected rule for that rule's clause only", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: "export default [];\n" }),
      eslint: createEslintPort({
        query: TWO_RULES_IN_EFFECT,
        lintFiles: inlineMessageInA({
          messageId: "inline-disable",
          text: "// eslint-disable-next-line hone/no-class-authoring",
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "// eslint-disable-next-line hone/no-class-authoring",
            reach: "one-clause",
          },
        ],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });

  it("reports a disable naming both selected rules once for each clause", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: "export default [];\n" }),
      eslint: createEslintPort({
        query: TWO_RULES_IN_EFFECT,
        lintFiles: inlineMessageInA({
          messageId: "inline-disable",
          text: "/* eslint-disable hone/no-class-authoring, loops/no-for-of */",
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable hone/no-class-authoring, loops/no-for-of */",
            reach: "one-clause",
          },
          {
            kind: "inline-disable",
            clause: FOR_OF_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable hone/no-class-authoring, loops/no-for-of */",
            reach: "one-clause",
          },
        ],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });

  it("reports a disable naming no rule once for every selected clause", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: "export default [];\n" }),
      eslint: createEslintPort({
        query: TWO_RULES_IN_EFFECT,
        lintFiles: inlineMessageInA({
          messageId: "inline-disable",
          text: "/* eslint-disable */",
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
          {
            kind: "inline-disable",
            clause: FOR_OF_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
        ],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });

  it("reports a rule configuration naming one selected rule for that rule's clause only", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createProjectionRepository({ paths, text: "export default [];\n" }),
      eslint: createEslintPort({
        query: TWO_RULES_IN_EFFECT,
        lintFiles: inlineMessageInA({
          messageId: "inline-rule-config",
          text: '/* eslint loops/no-for-of: "off" */',
        }),
      }),
    }).run({
      ...createTwoClauseRun({ classSyntax, forOf, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-rule-config",
            clause: FOR_OF_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: '/* eslint loops/no-for-of: "off" */',
          },
        ],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_AND_FOR_OF,
      },
    });
  });
});

describe("the governance run, settled message handling", () => {
  it("orders native exceptions as ignores, overrides, then inline directives", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const report = await createRunner({
      paths,
      eslint: createEslintPort({
        query: queryOver({
          ignored: { "src/a.ts": "checked", "src/factory.ts": "ignored" },
          states: {
            ["src/a.ts hone/no-class-authoring"]: { state: "configured", severity: 1, options: [] },
            ["src/factory.ts hone/no-class-authoring"]: IGNORED,
          },
        }),
        lintFiles: inlineMessageInA({ messageId: "inline-disable", text: "/* eslint-disable */" }),
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      trackedPaths: [paths.fileA, paths.factory],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          { kind: "ignore", clause: CLASS_SYNTAX_OBJECT, file: "src/factory.ts" },
          { kind: "config-override", clause: CLASS_SYNTAX_OBJECT, file: "src/a.ts" },
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("orders native exceptions as inline directives, then suppression entries", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: SUPPRESSED_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, suppressionsJson] = built.value;
    const paths = { projectionFile, fileA, factory, suppressionsJson };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const report = await createRunner({
      paths,
      eslint: createEslintPort({
        lintFiles: inlineMessageInA({ messageId: "inline-disable", text: "/* eslint-disable */" }),
      }),
      repository: createRepository({
        paths,
        suppressionsAt: suppressionsAnswering({ "src/a.ts": { [RULE_ID]: { count: 1 } } }),
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      trackedPaths: [paths.suppressionsJson, paths.fileA, paths.factory],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            line: 2,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
          {
            kind: "suppression-entry",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            location: "eslint-suppressions.json",
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });

  it("orders native exceptions as suppression entries, then script options", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: SCRIPTED_AND_SUPPRESSED_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageJson, suppressionsJson] = built.value;
    const paths = { projectionFile, fileA, factory, packageJson, suppressionsJson };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: scriptsAnswering({ lint: `eslint --rule '${RULE_ID}: off' src` }),
        suppressionsAt: suppressionsAnswering({ "src/a.ts": { [RULE_ID]: { count: 1 } } }),
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      trackedPaths: [paths.packageJson, paths.suppressionsJson, paths.fileA, paths.factory],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [
          {
            kind: "suppression-entry",
            clause: CLASS_SYNTAX_OBJECT,
            file: "src/a.ts",
            location: "eslint-suppressions.json",
          },
          {
            kind: "command-line-option",
            clause: CLASS_SYNTAX_OBJECT,
            location: "package.json",
            script: "lint",
            option: "--rule hone/no-class-authoring: off",
            cause: { kind: "weakens-run" },
          },
        ],
        projection: "current",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS,
      },
    });
  });
});

describe("the governance run with nothing to lint", () => {
  it("skips the governance lint when no TypeScript file is under check, still scanning tracked paths", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: SCRIPTED_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageJson] = built.value;
    const paths = { projectionFile, fileA, factory, packageJson };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintFiles = lintResolving({
      outcome: "failed",
      error: { kind: "tool-failed", detail: 'No files matching the pattern "." were found.' },
    });
    const eslint = createEslintPort({ lintFiles });

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        packageScriptsAt: scriptsAnswering({ lint: `eslint --rule '${RULE_ID}: off' src` }),
      }),
      eslint,
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      files: [],
      trackedPaths: [paths.packageJson],
    });

    expect({
      report,
      governanceInstances: vi.mocked(eslint.createGovernanceInstance).mock.calls,
      lints: lintFiles.mock.calls,
    }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [
            {
              kind: "command-line-option",
              clause: CLASS_SYNTAX_OBJECT,
              location: "package.json",
              script: "lint",
              option: "--rule hone/no-class-authoring: off",
              cause: { kind: "weakens-run" },
            },
          ],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
          measured: [],
        },
      },
      governanceInstances: [],
      lints: [],
    });
  });
});

const WINDOWS_REPO_ROOT = "C:\\repo";
const WINDOWS_INSTALL_ROOT = "C:\\repo\\node_modules\\@hailstails\\hone";
const WINDOWS_PIECE_ROOT = "C:\\repo\\node_modules\\@hailstails\\hone\\mechanisms\\eslint\\CD-14";
const WINDOWS_PLUGIN_MODULE_PATH =
  "C:\\repo\\node_modules\\@hailstails\\hone\\mechanisms\\eslint\\CD-14\\cd14\\cd14.eslint-plugin.ts";
const OTHER_DRIVE_PIECE_ROOT = "D:\\dc\\mechanisms\\eslint\\CD-14";

const WINDOWS_PATH = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" });

const createWindowsRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
  readonly pieceRoot: string;
  readonly edition: Edition;
}) => ({
  declaredConfigRoots: [],
  files: [request.paths.fileA, request.paths.factory],
  trackedPaths: [],
  clauses: [
    {
      ...createClassClause({ classSyntax: request.classSyntax }),
      pieceRoot: request.pieceRoot,
      edition: request.edition,
    },
  ],
  records: [],
});

describe("the governance run on Windows paths", () => {
  it("is piece-invalid without loading for a piece on another drive from the repository, naming its piece root", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: [WINDOWS_REPO_ROOT, WINDOWS_INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [windowsRepoRoot, windowsInstallRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: CLASS_PLUGIN_MODULE });

    const report = await createRunner({
      paths,
      path: WINDOWS_PATH,
      repository: createProjectionRepository({ paths, text: "const a = 1;\n\n  class A {}\n" }),
      modules: { load },
    }).run({
      ...createWindowsRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        pieceRoot: OTHER_DRIVE_PIECE_ROOT,
      }),
      repoRoot: windowsRepoRoot,
      installRoot: windowsInstallRoot,
    });

    expect({ report, loads: load.mock.calls }).toEqual({
      report: {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: OTHER_DRIVE_PIECE_ROOT,
          detail: expect.stringContaining("different root"),
        },
      },
      loads: [],
    });
  });

  it("reports a hit in a linted file within the repository at its POSIX repository path", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: [WINDOWS_REPO_ROOT, WINDOWS_INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [windowsRepoRoot, windowsInstallRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      path: WINDOWS_PATH,
      repository: createProjectionRepository({ paths, text: "const a = 1;\n\n  class A {}\n" }),
      modules: modulesOver({ [WINDOWS_PLUGIN_MODULE_PATH]: CLASS_PLUGIN_MODULE }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: [{ filePath: "C:\\repo\\src\\a.ts", messages: [CLASS_MESSAGE] }],
        }),
      }),
    }).run({
      ...createWindowsRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        pieceRoot: WINDOWS_PIECE_ROOT,
      }),
      repoRoot: windowsRepoRoot,
      installRoot: windowsInstallRoot,
    });

    await expect(run).resolves.toEqual({
      outcome: "ok",
      value: {
        hits: [HIT_IN_A],
        nativeExceptions: [],
        projection: "out-of-date",
        slices: [],
        unprojectedFolders: [],
        measured: MEASURED_CLASS_IN_A,
      },
    });
  });

  it("reads the repository at its Windows root, asking for the projection and a tracked suppressions file by their repository paths", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: [WINDOWS_REPO_ROOT, WINDOWS_INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [windowsRepoRoot, windowsInstallRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "src/eslint-suppressions.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, sourceSuppressions] = built.value;
    const paths = { projectionFile, fileA, factory, sourceSuppressions };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const suppressionsAt = suppressionsAnswering({});
    const repository = createRepository({ paths, suppressionsAt });
    const repositoryAt = vi.fn<EslintRunnerPorts["repositoryAt"]>().mockReturnValue(repository);

    await eslintRunnerOver({
      projectionFile: paths.projectionFile,
      repositoryAt,
      coreInstall: SOURCE_INSTALL,
      path: WINDOWS_PATH,
      modules: modulesOver({ [WINDOWS_PLUGIN_MODULE_PATH]: CLASS_PLUGIN_MODULE }),
      eslint: createEslintPort({ lintFiles: lintResolving({ outcome: "ok", value: [] }) }),
    }).run({
      repoRoot: windowsRepoRoot,
      installRoot: windowsInstallRoot,
      ...createWindowsRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        pieceRoot: WINDOWS_PIECE_ROOT,
      }),
      trackedPaths: [paths.sourceSuppressions],
    });

    expect({
      repositories: repositoryAt.mock.calls,
      projections: vi.mocked(repository.projectionFiles.currentOf).mock.calls,
      suppressions: suppressionsAt.mock.calls,
    }).toEqual({
      repositories: [[{ repoRoot: windowsRepoRoot }]],
      projections: [[{ files: [paths.projectionFile] }]],
      suppressions: [[{ location: "src/eslint-suppressions.json" }]],
    });
  });
});

describe("plugin namespace ownership", () => {
  const createTeamRun = (request: {
    readonly classSyntax: ClauseAddress;
    readonly address: ClauseAddress;
    readonly paths: { readonly factory: RepoPath; readonly fileA: RepoPath };
    readonly pluginNamespace: string;
    readonly edition: Edition;
  }) =>
    createRunRequest({
      paths: request.paths,
      clauses: [
        {
          ...createClassClause({ classSyntax: request.classSyntax }),
          address: request.address,
          settings: { ...CLASS_SETTINGS, pluginNamespace: request.pluginNamespace },
          edition: request.edition,
        },
      ],
      records: [],
    });

  const createRefusedRun = (request: {
    readonly classSyntax: ClauseAddress;
    readonly paths: {
      readonly factory: RepoPath;
      readonly fileA: RepoPath;
      readonly projectionFile: RepoPath;
    };
    readonly ruleSet: string;
    readonly pluginNamespace: string;
    readonly edition: Edition;
    readonly repoRoot: AbsolutePath;
    readonly installRoot: AbsolutePath;
  }) =>
    createRunner({ paths: request.paths }).run({
      ...createRunRequest({
        paths: request.paths,
        clauses: [
          {
            ...createClassClause({ classSyntax: request.classSyntax }),
            address: clauseAddressSchema.parse(`${request.ruleSet}/CD-14#class-syntax`),
            settings: { ...CLASS_SETTINGS, pluginNamespace: request.pluginNamespace },
            edition: request.edition,
          },
        ],
        records: [],
      }),
      repoRoot: request.repoRoot,
      installRoot: request.installRoot,
    });

  it.each([
    {
      pluginNamespace: "hone",
      detail:
        "the plugin namespace hone belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-x",
      detail:
        "the plugin namespace hone-x belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-core",
      detail:
        "the plugin namespace hone-core belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
    {
      pluginNamespace: "hone-acme",
      detail:
        "the plugin namespace hone-acme belongs to Hone; the rule set acme must use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as belonging to the tool",
    async ({ pluginNamespace, detail }) => {
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const classSyntax = createClauseAddress("CD-14#class-syntax");

      assert(classSyntax.outcome === "ok");

      const run = createRefusedRun({
        classSyntax: classSyntax.value,
        repoRoot,
        installRoot,
        paths,
        edition: firstEdition.value,
        ruleSet: "acme",
        pluginNamespace,
      });

      await expect(run).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail,
        },
      });
    },
  );

  it.each([
    {
      pluginNamespace: "loops",
      detail:
        "the plugin namespace loops is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acmeish",
      detail:
        "the plugin namespace acmeish is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "acm",
      detail: "the plugin namespace acm is not owned by the rule set acme; use acme or acme-<name>",
    },
    {
      pluginNamespace: "honeycomb",
      detail:
        "the plugin namespace honeycomb is not owned by the rule set acme; use acme or acme-<name>",
    },
  ])(
    "refuses the namespace $pluginNamespace for a team piece as not owned by its rule set",
    async ({ pluginNamespace, detail }) => {
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const classSyntax = createClauseAddress("CD-14#class-syntax");

      assert(classSyntax.outcome === "ok");

      const run = createRefusedRun({
        classSyntax: classSyntax.value,
        repoRoot,
        installRoot,
        paths,
        edition: firstEdition.value,
        ruleSet: "acme",
        pluginNamespace,
      });

      await expect(run).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail,
        },
      });
    },
  );

  it.each(["honeycomb", "honeycomb-x"])(
    "accepts the namespace %s for the team rule set honeycomb",
    async (pluginNamespace) => {
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const classSyntax = createClauseAddress("CD-14#class-syntax");

      assert(classSyntax.outcome === "ok");

      const run = createRefusedRun({
        classSyntax: classSyntax.value,
        repoRoot,
        installRoot,
        paths,
        edition: firstEdition.value,
        ruleSet: "honeycomb",
        pluginNamespace,
      });

      await expect(run).resolves.toMatchObject({
        outcome: "ok",
      });
    },
  );

  it("keeps the plain reserved message for hone-core on Hone's own rule set", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createRunRequest({
        paths,
        clauses: [
          {
            ...classClause,
            edition: firstEdition.value,
            settings: { ...CLASS_SETTINGS, pluginNamespace: "hone-core" },
          },
        ],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        detail: "the plugin namespace hone-core is reserved for hone's own rules",
      },
    });
  });

  it.each(["", "acme-", "Acme", "acme--x", "-acme"])(
    "rejects the malformed namespace %j",
    async (pluginNamespace) => {
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const classSyntax = createClauseAddress("CD-14#class-syntax");

      assert(classSyntax.outcome === "ok");

      const run = createRefusedRun({
        classSyntax: classSyntax.value,
        repoRoot,
        installRoot,
        paths,
        edition: firstEdition.value,
        ruleSet: "acme",
        pluginNamespace,
      });

      await expect(run).resolves.toMatchObject({
        outcome: "failed",
        error: { kind: "piece-invalid" },
      });
    },
  );

  it.each(["acme", "acme-x", "acme-cd14"])(
    "accepts the namespace %s for a team piece",
    async (pluginNamespace) => {
      const addresses = everyOk({
        entries: HONE_AND_TEAM_CLASS_SYNTAX,
        resolve: createClauseAddress,
      });
      assert(addresses.outcome === "ok");
      const [classSyntax, acmeClassSyntax] = addresses.value;
      const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const [projectionFile, fileA, factory] = built.value;
      const paths = { projectionFile, fileA, factory };
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const run = createRunner({ paths }).run({
        ...createTeamRun({
          classSyntax,
          address: acmeClassSyntax,
          paths,
          edition: firstEdition.value,
          pluginNamespace,
        }),
        repoRoot,
        installRoot,
      });

      await expect(run).resolves.toMatchObject({
        outcome: "ok",
      });
    },
  );

  it("still accepts Hone's own namespaces for the shared rule set", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({ outcome: "ok" });
  });
});

const ROOT_PROJECTION_WITH_PACKAGE_LOCATION = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "packages/a/src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PACKAGE_A_SLICE = `import piece0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const createPackageRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: {
    readonly factory: RepoPath;
    readonly fileA: RepoPath;
    readonly packageAConfig: RepoPath;
    readonly packageFactory: RepoPath;
    readonly packageFileA: RepoPath;
  };
  readonly edition: Edition;
}) => ({
  ...createRunRequest({
    paths: request.paths,
    clauses: [
      { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
    ],
    records: [
      {
        ...createAuthorisedFactory({ classSyntax: request.classSyntax }),
        file: request.paths.packageFactory,
      },
    ],
  }),
  files: [request.paths.packageFileA, request.paths.packageFactory],
  trackedPaths: [
    request.paths.packageFileA,
    request.paths.packageFactory,
    request.paths.packageAConfig,
  ],
});

const PACKAGE_LOCATION_LOST = queryOver({
  ignored: { "packages/a/src/a.ts": "checked", "packages/a/src/factory.ts": "checked" },
  states: {
    [`packages/a/src/a.ts ${RULE_ID}`]: ERROR,
    [`packages/a/src/factory.ts ${RULE_ID}`]: ERROR,
  },
});

const createPackageRepository = (request: {
  readonly paths: { readonly packageASliceFile: RepoPath; readonly projectionFile: RepoPath };
  readonly slice: CurrentProjection;
}): EslintRepository =>
  createRepository({
    paths: request.paths,
    projectionFiles: createHeldProjectionFiles(
      new Map([
        [request.paths.projectionFile, present(ROOT_PROJECTION_WITH_PACKAGE_LOCATION)],
        [request.paths.packageASliceFile, request.slice],
      ]),
    ),
  });

describe("package projection slices, their bytes", () => {
  it("treats a folder with a tracked eslint.config as a config root, naming its missing slice beside a current root projection and the run's hits", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "team.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/team.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageAConfig, packageASliceFile] = built.value;
    const paths = { projectionFile, fileA, factory, packageAConfig, packageASliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createHeldProjectionFiles(
      new Map([
        [paths.projectionFile, present(ENABLING_PROJECTION)],
        [paths.packageASliceFile, ABSENT_PROJECTION],
      ]),
    );

    const report = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
      eslint: createEslintPort({
        lintFiles: lintResolving({
          outcome: "ok",
          value: linted({ messagesInA: [CLASS_MESSAGE] }),
        }),
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      trackedPaths: [paths.fileA, paths.factory, paths.packageAConfig],
    });

    expect(projectionFiles.currentOf).toHaveBeenCalledWith({ files: [paths.packageASliceFile] });
    expect({ report }).toEqual({
      report: {
        outcome: "ok",
        value: {
          hits: [HIT_IN_A],
          nativeExceptions: [],
          projection: "current",
          slices: [{ slice: "packages/a/team.eslint.mjs", state: "missing" }],
          unprojectedFolders: [],
          measured: MEASURED_CLASS,
        },
      },
    });
  });

  it("names a package slice that is out of date for the records under its folder", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: PACKAGE_A_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    ] = built.value;
    const paths = {
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createPackageRepository({ paths, slice: present(ENABLING_PROJECTION) }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: { "packages/a/src/a.ts": "checked", "packages/a/src/factory.ts": "checked" },
          states: {
            ["packages/a/src/a.ts hone/no-class-authoring"]: ERROR,
            ["packages/a/src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: {
        projection: "current",
        slices: [{ slice: "packages/a/disciplines.eslint.mjs", state: "out-of-date" }],
      },
    });
  });
});

describe("package projection slices, applied by the team's config", () => {
  it("names the package slice as not applied when ESLint resolves per file and the package's carve-outs are not in effect", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "team.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/a/src/a.ts",
        "packages/a/src/factory.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/team.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    ] = built.value;
    const paths = {
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createPackageRepository({ paths, slice: present(PACKAGE_A_SLICE) }),
      eslint: createEslintPort({ query: PACKAGE_LOCATION_LOST }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      ...NOT_INCLUDED,
      value: {
        ...NOT_INCLUDED.value,
        slices: [{ slice: "packages/a/team.eslint.mjs", state: "not-applied" }],
      },
    });
  });

  it("names no slice as not applied when ESLint resolves every file from the repository root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/a/src/a.ts",
        "packages/a/src/factory.ts",
        "packages/a/eslint.config.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageFileA, packageFactory, packageAConfig] =
      built.value;
    const paths = { projectionFile, fileA, factory, packageFileA, packageFactory, packageAConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRootRepository({
        paths,
        projectionFiles: createRootProjectionFiles({
          paths,
          current: present(ROOT_PROJECTION_WITH_PACKAGE_LOCATION),
        }),
      }),
      eslint: createEslintPort({ query: PACKAGE_LOCATION_LOST }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });
});

const ROOT_PROJECTION_WITH_TWO_PACKAGE_LOCATIONS = `import piece0 from "./node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "packages/a/src/factory.ts",
      "packages/b/src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const createTwoPackageRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: {
    readonly packageAConfig: RepoPath;
    readonly packageBConfig: RepoPath;
    readonly packageBFactory: RepoPath;
    readonly packageFactory: RepoPath;
  };
  readonly edition: Edition;
  readonly roots: readonly AbsolutePath[];
}) => ({
  repoRoot: request.roots[0],
  installRoot: request.roots[1],
  declaredConfigRoots: [],
  clauses: [
    { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
  ],
  records: [
    {
      ...createAuthorisedFactory({ classSyntax: request.classSyntax }),
      file: request.paths.packageFactory,
    },
    {
      ...createAuthorisedFactory({ classSyntax: request.classSyntax }),
      file: request.paths.packageBFactory,
    },
  ],
  files: [request.paths.packageFactory, request.paths.packageBFactory],
  trackedPaths: [
    request.paths.packageFactory,
    request.paths.packageBFactory,
    request.paths.packageAConfig,
    request.paths.packageBConfig,
  ],
});

describe("package projection slices, not applied in one package of several", () => {
  it("names only the package whose carve-out is lost, leaving a sibling whose carve-out holds", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const built = everyOk({ entries: TWO_PACKAGE_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      packageFactory,
      packageBFactory,
      packageAConfig,
      packageBConfig,
      packageASliceFile,
      packageBSliceFile,
    ] = built.value;
    const paths = { packageAConfig, packageBConfig, packageBFactory, packageFactory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths: { projectionFile },
      repository: createRepository({
        paths: { projectionFile },
        projectionFiles: createHeldProjectionFiles(
          new Map([
            [projectionFile, present(ROOT_PROJECTION_WITH_TWO_PACKAGE_LOCATIONS)],
            [packageASliceFile, present(PACKAGE_A_SLICE)],
            [packageBSliceFile, present(PACKAGE_A_SLICE)],
          ]),
        ),
      }),
      eslint: createEslintPort({
        query: queryOver({
          ignored: {
            "packages/a/src/factory.ts": "checked",
            "packages/b/src/factory.ts": "checked",
          },
          states: {
            ["packages/a/src/factory.ts hone/no-class-authoring"]: ERROR,
            ["packages/b/src/factory.ts hone/no-class-authoring"]: OFF,
          },
        }),
      }),
    }).run(
      createTwoPackageRun({
        classSyntax: classSyntax.value,
        paths,
        edition: firstEdition.value,
        roots: roots.value,
      }),
    );

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [{ slice: "packages/a/disciplines.eslint.mjs", state: "not-applied" }] },
    });
  });
});

describe("package projection slices, projected", () => {
  it("projects the root projection and each package's slice, the package's records relative to its folder", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const authorisedFactory = createAuthorisedFactory({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: TEAM_PACKAGE_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, packageFactory, packageAConfig, packageASliceFile] = built.value;
    const paths = { projectionFile, packageFactory, packageAConfig, packageASliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = {
      ...createHeldProjectionFiles(
        new Map([
          [paths.projectionFile, ABSENT_PROJECTION],
          [paths.packageASliceFile, ABSENT_PROJECTION],
        ]),
      ),
      writeAt: vi
        .fn<ProjectionFiles["writeAt"]>()
        .mockReturnValueOnce(writtenAt(paths.projectionFile))
        .mockReturnValueOnce(writtenAt(paths.packageASliceFile)),
    };

    const write = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [paths.packageAConfig],
        records: [{ ...authorisedFactory, file: paths.packageFactory }],
      }),
      repoRoot,
      installRoot,
    });

    expect({ write, fileWrites: projectionFiles.writeAt.mock.calls }).toEqual({
      write: {
        outcome: "ok",
        value: [
          { path: "team.eslint.mjs", effect: "written" },
          { path: "packages/a/team.eslint.mjs", effect: "written" },
        ],
      },
      fileWrites: [
        [{ file: paths.projectionFile, text: ROOT_PROJECTION_WITH_PACKAGE_LOCATION }],
        [{ file: paths.packageASliceFile, text: PACKAGE_A_SLICE }],
      ],
    });
  });
});

describe("package projection slices, which roots they cover", () => {
  it("requires no slice for a folder with a tracked config when ESLint resolves every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/a/eslint.config.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageAConfig] = built.value;
    const paths = { projectionFile, fileA, factory, packageAConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths, repository: createRootRepository({ paths }) }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      trackedPaths: [paths.fileA, paths.factory, paths.packageAConfig],
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { projection: "current", slices: [], unprojectedFolders: [] },
    });
  });

  it("still requires the slice of a root disciplines.json declares when ESLint resolves every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/web",
        "packages/web/disciplines.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageWeb, packageWebSliceFile] = built.value;
    const paths = { projectionFile, fileA, factory, packageWeb, packageWebSliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRootRepository({
        paths,
        projectionFiles: createHeldProjectionFiles(
          new Map([
            [paths.projectionFile, present(ENABLING_PROJECTION)],
            [paths.packageWebSliceFile, ABSENT_PROJECTION],
          ]),
        ),
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      declaredConfigRoots: [paths.packageWeb],
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [{ slice: "packages/web/disciplines.eslint.mjs", state: "missing" }] },
    });
  });

  it("names a declared root with no eslint.config on disk as unconfigured, since nothing there loads its slice", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "team.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/web",
        "packages/web/team.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageWeb, packageWebSliceFile] = built.value;
    const paths = { projectionFile, fileA, factory, packageWeb, packageWebSliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const folderConfiguration = vi
      .fn<EslintRepository["folderConfiguration"]>()
      .mockReturnValue("unconfigured");

    const report = await createRunner({
      paths,
      repository: createRepository({
        paths,
        projectionFiles: createHeldProjectionFiles(
          new Map([
            [paths.projectionFile, present(ENABLING_PROJECTION)],
            [paths.packageWebSliceFile, ABSENT_PROJECTION],
          ]),
        ),
        folderConfiguration,
      }),
    }).run({
      repoRoot,
      installRoot,
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      declaredConfigRoots: [paths.packageWeb],
    });

    expect(folderConfiguration.mock.calls).toEqual([[{ folder: paths.packageWeb }]]);
    expect(report).toMatchObject({
      outcome: "ok",
      value: {
        slices: [
          { slice: "packages/web/team.eslint.mjs", state: "missing" },
          { slice: "packages/web/team.eslint.mjs", state: "unconfigured" },
        ],
      },
    });
  });

  it("projects only the root slice for a folder with a tracked config when ESLint resolves every file from the root config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "packages/a/eslint.config.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, packageAConfig] = built.value;
    const paths = { projectionFile, packageAConfig };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createRootProjectionFiles({ paths, current: ABSENT_PROJECTION });

    await createRunner({
      paths,
      repository: createRootRepository({ paths, projectionFiles }),
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [paths.packageAConfig],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect(projectionFiles.writeAt.mock.calls).toEqual([
      [{ file: paths.projectionFile, text: ENABLING_PROJECTION }],
    ]);
  });
});

const packageQueryUnderIgnoringRoot = (request: {
  readonly factory: RuleState;
}): QueryInstance => ({
  ...queryOver({
    ignored: { "packages/a/src/a.ts": "checked", "packages/a/src/factory.ts": "checked" },
    states: {
      [`packages/a/src/a.ts ${RULE_ID}`]: ERROR,
      [`packages/a/src/factory.ts ${RULE_ID}`]: request.factory,
    },
  }),
  configFileOf: () => Promise.resolve(ROOT_CONFIG),
});

const createRootIgnoringEslint = (request: { readonly factory: RuleState }): EslintPort =>
  createAskingEslintPort({
    query: packageQueryUnderIgnoringRoot(request),
    ignoredByConfig: vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_IGNORED),
  });

const runUnderIgnoringRoot = async (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: {
    readonly packageAConfig: RepoPath;
    readonly packageASliceFile: RepoPath;
    readonly packageFactory: RepoPath;
    readonly projectionFile: RepoPath;
  };
  readonly rootProjection: CurrentProjection;
  readonly edition: Edition;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) => {
  const projectionFiles = createHeldProjectionFiles(
    new Map([
      [request.paths.projectionFile, request.rootProjection],
      [request.paths.packageASliceFile, present(ENABLING_PROJECTION)],
    ]),
  );
  const eslint = createRootIgnoringEslint({ factory: OFF });
  const write = await createRunner({
    paths: request.paths,
    repository: createRepository({ paths: request.paths, projectionFiles }),
    eslint,
  }).project({
    ...createProjectRequest({
      classSyntax: request.classSyntax,
      edition: request.edition,
      trackedPaths: [request.paths.packageAConfig],
      records: [
        {
          ...createAuthorisedFactory({ classSyntax: request.classSyntax }),
          file: request.paths.packageFactory,
        },
      ],
    }),
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
  });
  return {
    write,
    fileWrites: projectionFiles.writeAt.mock.calls,
    asked: vi.mocked(eslint.ignoredByConfig).mock.calls,
  };
};

describe("package projection slices, under a folder the repository root config ignores", () => {
  it("still names the missing slice, since linting from that folder loads its config without the root's ignores", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: PACKAGE_A_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    ] = built.value;
    const paths = {
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createPackageRepository({ paths, slice: ABSENT_PROJECTION }),
      eslint: createRootIgnoringEslint({ factory: OFF }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [{ slice: "packages/a/disciplines.eslint.mjs", state: "missing" }] },
    });
  });

  it("still names the slice out of date after an exception is added there", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: PACKAGE_A_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    ] = built.value;
    const paths = {
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createPackageRepository({ paths, slice: present(ENABLING_PROJECTION) }),
      eslint: createRootIgnoringEslint({ factory: OFF }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [{ slice: "packages/a/disciplines.eslint.mjs", state: "out-of-date" }] },
    });
  });

  it("names the slice not applied when the package's own config, the one its lint loads, does not carry its carve-out", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: PACKAGE_A_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    ] = built.value;
    const paths = {
      projectionFile,
      fileA,
      factory,
      packageFileA,
      packageFactory,
      packageAConfig,
      packageASliceFile,
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createPackageRepository({ paths, slice: present(PACKAGE_A_SLICE) }),
      eslint: createRootIgnoringEslint({ factory: ERROR }),
    }).run({
      ...createPackageRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [{ slice: "packages/a/disciplines.eslint.mjs", state: "not-applied" }] },
    });
  });
});

describe("package projection slices, projected under a folder the repository root config ignores", () => {
  it("hands the package slice there its own text, beside the root projection, asking no config about any folder", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "packages/a/src/factory.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/disciplines.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, packageFactory, packageAConfig, packageASliceFile] = built.value;
    const paths = { projectionFile, packageFactory, packageAConfig, packageASliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projected = runUnderIgnoringRoot({
      classSyntax: classSyntax.value,
      repoRoot,
      installRoot,
      paths,
      edition: firstEdition.value,
      rootProjection: present(ROOT_PROJECTION_WITH_PACKAGE_LOCATION),
    });

    await expect(projected).resolves.toEqual({
      write: expect.anything(),
      fileWrites: [
        [{ file: paths.projectionFile, text: ROOT_PROJECTION_WITH_PACKAGE_LOCATION }],
        [{ file: paths.packageASliceFile, text: PACKAGE_A_SLICE }],
      ],
      asked: [],
    });
  });

  it("hands the same texts whether or not the root projection exists yet", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "packages/a/src/factory.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/disciplines.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, packageFactory, packageAConfig, packageASliceFile] = built.value;
    const paths = { projectionFile, packageFactory, packageAConfig, packageASliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const first = await runUnderIgnoringRoot({
      classSyntax: classSyntax.value,
      repoRoot,
      installRoot,
      paths,
      edition: firstEdition.value,
      rootProjection: ABSENT_PROJECTION,
    });
    const second = await runUnderIgnoringRoot({
      classSyntax: classSyntax.value,
      repoRoot,
      installRoot,
      paths,
      edition: firstEdition.value,
      rootProjection: present(ROOT_PROJECTION_WITH_PACKAGE_LOCATION),
    });

    const written = {
      write: expect.anything(),
      fileWrites: [
        [{ file: paths.projectionFile, text: ROOT_PROJECTION_WITH_PACKAGE_LOCATION }],
        [{ file: paths.packageASliceFile, text: PACKAGE_A_SLICE }],
      ],
      asked: [],
    };

    expect({ first, second }).toEqual({ first: written, second: written });
  });
});

const createNestedRun = (request: {
  readonly classSyntax: ClauseAddress;
  readonly paths: {
    readonly factory: RepoPath;
    readonly fileA: RepoPath;
    readonly nestedFile: RepoPath;
    readonly nestedSelection: RepoPath;
    readonly packageBConfig: RepoPath;
  };
  readonly edition: Edition;
}) => ({
  ...createRunRequest({
    paths: request.paths,
    clauses: [
      { ...createClassClause({ classSyntax: request.classSyntax }), edition: request.edition },
    ],
    records: [
      {
        ...createAuthorisedFactory({ classSyntax: request.classSyntax }),
        file: request.paths.nestedFile,
      },
    ],
  }),
  files: [request.paths.fileA, request.paths.factory, request.paths.nestedFile],
  trackedPaths: [
    request.paths.fileA,
    request.paths.factory,
    request.paths.nestedFile,
    request.paths.nestedSelection,
    request.paths.packageBConfig,
  ],
});

const NESTED_SKIPPED = {
  slice: "packages/b/disciplines.eslint.mjs",
  state: "nested-configuration",
};

const NESTED_FOLDER = { folder: "packages/b", selectionFolder: "packages/b" };

const nestedQuery = (request: { readonly old: RuleState }) =>
  queryOver({
    ignored: { ...CHECKED, "packages/b/src/old.ts": "checked" },
    states: {
      [`src/a.ts ${RULE_ID}`]: ERROR,
      [`src/factory.ts ${RULE_ID}`]: ERROR,
      [`packages/b/src/old.ts ${RULE_ID}`]: request.old,
    },
  });

describe("package projection slices, a folder holding its own disciplines.json", () => {
  it("names the folder beside a not-included projection when its own config loses the carve-out this repository records there", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/b/eslint.config.mjs",
        "packages/b/disciplines.json",
        "packages/b/src/old.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile] =
      built.value;
    const paths = { projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({ query: nestedQuery({ old: ERROR }) }),
    }).run({
      ...createNestedRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual({
      ...NOT_INCLUDED,
      value: {
        ...NOT_INCLUDED.value,
        slices: [NESTED_SKIPPED],
        unprojectedFolders: [NESTED_FOLDER],
      },
    });
  });

  it("names no slice when the projection is in effect there, yet still names the folder as one whose files load its own config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/b/eslint.config.mjs",
        "packages/b/disciplines.json",
        "packages/b/src/old.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile] =
      built.value;
    const paths = { projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      eslint: createEslintPort({ query: nestedQuery({ old: OFF }) }),
    }).run({
      ...createNestedRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [], unprojectedFolders: [NESTED_FOLDER] },
    });
  });

  it("names nothing for a folder with no file under check", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/b/eslint.config.mjs",
        "packages/b/disciplines.json",
        "packages/b/src/old.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile] =
      built.value;
    const paths = { projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({ paths }).run({
      repoRoot,
      installRoot,
      ...createNestedRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      files: [paths.fileA, paths.factory],
    });

    await expect(run).resolves.toMatchObject({
      outcome: "ok",
      value: { slices: [], unprojectedFolders: [] },
    });
  });

  it("names nothing when ESLint resolves every file from the repository root config, which never loads the folder's own config", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "src/a.ts",
        "src/factory.ts",
        "packages/b/eslint.config.mjs",
        "packages/b/disciplines.json",
        "packages/b/src/old.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile] =
      built.value;
    const paths = { projectionFile, fileA, factory, packageBConfig, nestedSelection, nestedFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const run = createRunner({
      paths,
      repository: createRootRepository({ paths }),
      eslint: createEslintPort({ query: nestedQuery({ old: ERROR }) }),
    }).run({
      ...createNestedRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    await expect(run).resolves.toEqual(NOT_INCLUDED);
  });
});

describe("package projection slices, a run that cannot finish", () => {
  it("writes and removes nothing when one slice cannot be read", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: [
        "disciplines.eslint.mjs",
        "packages/a/eslint.config.mjs",
        "packages/a/disciplines.eslint.mjs",
        "packages/old/disciplines.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, packageAConfig, packageASliceFile, oldSliceFile] = built.value;
    const paths = { projectionFile, packageAConfig, packageASliceFile, oldSliceFile };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFiles = createAnsweringProjectionFiles(
      unreadableProjection(paths.packageASliceFile),
    );

    const write = await createRunner({
      paths,
      repository: createRepository({ paths, projectionFiles }),
    }).project({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [paths.packageAConfig, paths.oldSliceFile],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect({
      write,
      writes: projectionFiles.writeAt.mock.calls,
      removals: projectionFiles.removeAt.mock.calls,
    }).toEqual({
      write: {
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          file: "packages/a/disciplines.eslint.mjs",
          detail: "EACCES",
        },
      },
      writes: [],
      removals: [],
    });
  });
});

describe("createEslintRunner", () => {
  it("looks for the projection at the file it is handed, in the repository it runs over", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({
      entries: ["team.eslint.mjs", "src/a.ts", "src/factory.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { fileA, factory };
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const runner = createEslintRunner({
      projectionFile,
      fileText: {
        exists,
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      fileRemoval: { remove: vi.fn() },
      modules: modulesOver(PLUGIN_MODULES),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      eslint: createEslintPort({}),
      moduleExtension: ".ts",
    });

    const report = await runner.run({
      ...createRunRequest({ paths, clauses: [], records: [] }),
      repoRoot,
      installRoot,
    });

    expect({ report, probed: exists.mock.calls }).toEqual({
      report: {
        outcome: "ok",
        value: { hits: [], measured: [], nativeExceptions: [], projection: "missing", slices: [] },
      },
      probed: [[{ path: "/repo/team.eslint.mjs" }]],
    });
  });
});

describe("createVersionOneProjectionPort", () => {
  it("names the projection file it is handed and the selected legacy rule without reading the file or writing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("team.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const write = vi.fn();
    const remove = vi.fn();
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write,
      },
      fileRemoval: { remove },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const inspection = projection.inspect({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    await expect(inspection).resolves.toEqual({
      outcome: "ok",
      value: {
        files: [projectionFile],
        ruleIds: new Map([["CD-14#class-syntax", RULE_ID]]),
      },
    });
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("prepares the projection at the file it is handed", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("team.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const prepared = await projection.prepare({
      ...createProjectRequest({
        classSyntax: classSyntax.value,
        edition: firstEdition.value,
        trackedPaths: [],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect(prepared).toEqual({
      outcome: "ok",
      value: [{ path: projectionFile, effect: "written" }],
    });
  });
});

describe("createVersionOneProjectionPort mapping a version 1 projection's imports", () => {
  it("replaces a version 1 plugin import with the planned namespace's own import, relative to the projection's folder, keeping the rest of the text", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const packageASliceFile = built.value;
    const handed = createRepoPath("disciplines.eslint.mjs");
    assert(handed.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile: handed.value,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const defaultExport = "export default [{ plugins: { hone: piece0 } }];\n";

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
      },
      file: packageASliceFile,
      text: `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";\n${defaultExport}`,
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value:
        'import piece0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";\nexport default [{ plugins: { hone: piece0 } }];\n',
    });
  });

  it("replaces a version 1 plugin import whose namespace draws on two modules with the namespace plugin created from both, imported relative to the projection's folder", async () => {
    const addresses = everyOk({ entries: TWO_PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [classSyntax, forOf] = addresses.value;
    const classClause = createClassClause({ classSyntax });
    const loopsClause = createLoopsClause({ forOf });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const packageASliceFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageASliceFile.outcome === "ok");
    const handed = createRepoPath("disciplines.eslint.mjs");
    assert(handed.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile: handed.value,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const defaultExport = "export default [{ plugins: { hone: piece0 } }];\n";
    const loopsInHone: RunnerClause = {
      ...loopsClause,
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "hone",
        pluginModule: "loops/loops.eslint-plugin.ts",
        rule: "no-for-of",
      },
    };

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
        clauses: [{ ...classClause, edition: firstEdition.value }, loopsInHone],
      },
      file: packageASliceFile.value,
      text: `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";\n${defaultExport}`,
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: `import piece0_create from "../../node_modules/@hailstails/hone/src/namespace-plugin.ts";
import piece0_0 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";
import piece0_1 from "../../node_modules/@hailstails/hone/mechanisms/eslint/CD-15/loops/loops.eslint-plugin.ts";
const piece0 = piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_0.rules["no-class-authoring"], "no-for-of": piece0_1.rules["no-for-of"] } });
export default [{ plugins: { hone: piece0 } }];
`,
    });
  });

  it("refuses naming a version 1 namespace that no planned clause holds", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
      },
      file: projectionFile,
      text: 'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n',
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail:
          "the version 1 projection imports the hone-cd2 rules, but no selected check draws on them",
      },
    });
  });

  it("returns a projection with no version 1 plugin import as it was, planning nothing", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const projectionFile = built.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projection = createVersionOneProjectionPort({
      projectionFile,
      fileText: {
        exists: () => "absent",
        read: ({ path }) => ({
          outcome: "failed",
          error: { kind: "unreadable", path, detail: "absent" },
        }),
        write: vi.fn(),
      },
      fileRemoval: { remove: vi.fn() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      moduleExtension: ".ts",
    });
    const text = 'import tseslint from "typescript-eslint";\nexport default [];\n';

    const mapped = await projection.mapImportsToVersionTwo({
      projection: {
        ...createProjectRequest({
          classSyntax: classSyntax.value,
          edition: firstEdition.value,
          trackedPaths: [],
          records: [],
        }),
        repoRoot,
        installRoot,
        clauses: [],
      },
      file: projectionFile,
      text,
    });

    expect(mapped).toEqual({ outcome: "ok", value: text });
  });
});

describe("eslintRunnerOver, over a clause whose piece reuses a typescript-eslint rule", () => {
  it("runs nothing and fails the run when the reused package is unavailable", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const unavailable: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "@typescript-eslint/eslint-plugin",
          peer: "optional",
          supported: "^8.73.0",
          found: "not installed",
        },
      ],
    };
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "failed", error: unavailable });
    const lintFiles = vi.fn<GovernanceInstance["lintFiles"]>();
    const reusingClause: RunnerClause = {
      ...classClause,
      edition: firstEdition.value,
      settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
    };
    const runner = createRunner({
      paths,
      eslint: {
        ...createEslintPort({ lintFiles }),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    const outcome = await runner.run({
      ...createRunRequest({
        paths,
        clauses: [{ ...classClause, edition: firstEdition.value }, reusingClause],
        records: [],
      }),
      repoRoot,
      installRoot,
    });

    expect(outcome).toEqual({ outcome: "failed", error: unavailable });
    expect(readSources.mock.calls).toEqual([[{ sources: ["typescript-eslint"] }]]);
    expect(lintFiles).not.toHaveBeenCalled();
  });

  it("conforms nothing and fails when the reused package is unavailable", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const classClause = createClassClause({ classSyntax: classSyntax.value });
    const built = everyOk({
      entries: ["disciplines.eslint.mjs", "cases/class.ts"] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [projectionFile, classCase] = built.value;
    const paths = { projectionFile, classCase };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readSources = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();
    const runner = createRunner({
      paths,
      eslint: {
        ...createEslintPort({ lintSourceCases }),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    const verdicts = await runner.conform({
      clause: {
        ...classClause,
        edition: firstEdition.value,
        settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
      },
      cases: [{ ...CLASS_CASE, fileName: paths.classCase }],
    });

    expect(verdicts).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });
    expect(readSources.mock.calls).toEqual([[{ sources: ["typescript-eslint"] }]]);
    expect(lintSourceCases).not.toHaveBeenCalled();
  });

  it("asks for no reused package when no clause reuses a rule", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: CLASS_RUN_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [projectionFile, fileA, factory] = built.value;
    const paths = { projectionFile, fileA, factory };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "ok", value: { read: vi.fn<ReusedRulePort["read"]>() } });
    const runner = createRunner({
      paths,
      eslint: {
        ...createEslintPort({}),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    const outcome = await runner.run({
      ...createClassRun({ classSyntax: classSyntax.value, paths, edition: firstEdition.value }),
      repoRoot,
      installRoot,
    });

    expect({ ran: outcome.outcome, requested: readSources.mock.calls }).toEqual({
      ran: "ok",
      requested: [[{ sources: [] }]],
    });
  });
});
