import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
import { applyProjectionEntries } from "../../src/application/projection/apply-projection-entries.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../src/domain/repository/changed-files.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { Edition } from "../../src/domain/rule-set/edition-types.ts";
import type { CheckHit, CheckMeasurement } from "../../src/domain/runner/check-observations.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../src/domain/settings/test-files.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import type { EslintPlatformPorts } from "../../src/infrastructure/engines/eslint/runner/checks-runner/checks-ports.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
} from "../../src/infrastructure/engines/eslint/runner/checks-runner/checks-runner.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
} from "../../src/infrastructure/engines/eslint/runner/projection/checks-projection.ts";
import { createEslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import type { RuleState } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-config-schema.ts";
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainModules,
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

type EslintLineRow = {
  readonly line: string;
  readonly toolchainModules: EslintToolchainModules;
};

const fileText = createDefaultFileTextPort({});

const fileRemoval = createDefaultFileRemovalPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/checks-runner-integration`;

const PEER_LOCATION = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
}).location;

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const CHECKS: readonly EngineCheck[] = [
  {
    name: "class-keyword",
    symptom: {
      ruleSet: TOOL_RULE_SET,
      name: "authored-class-or-this",
      title: "Authored class or this",
    },
    engines: [{ name: "walker" }, { name: "eslint" }],
  },
  {
    name: "static-members-only",
    symptom: {
      ruleSet: TOOL_RULE_SET,
      name: "authored-class-or-this",
      title: "Authored class or this",
    },
    engines: [{ name: "eslint" }],
  },
];

const RUNNER_PORTS = {
  fileText,
  fileRemoval,
  modules: createDefaultModuleLoaderPort({}),
  path,
  moduleExtension: ".ts",
} satisfies Omit<EslintPlatformPorts, "eslint">;

const MJS_RUN = {
  installRoot: INSTALL_ROOT,
  uncheckedPaths: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  checks: CHECKS,
  declaredConfigRoots: [],
  projectionKind: "mjs",
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
} satisfies Partial<NamedEslintRunRequest>;

const writePackageRoots = (request: { readonly repo: string }) => [
  scratch.removeTree({ path: request.repo }),
  scratch.makeDirectory({ path: `${request.repo}/packages/a` }),
  scratch.makeDirectory({ path: `${request.repo}/packages/b` }),
  fileText.write({ path: `${request.repo}/packages/a/eslint.config.mjs`, text: TEAM_CONFIG }),
  fileText.write({ path: `${request.repo}/packages/b/eslint.config.mjs`, text: TEAM_CONFIG }),
  fileText.write({ path: `${request.repo}/packages/b/kept.ts`, text: ONE_CLASS }),
];

const createBindings = (edition: Edition): NamedEslintRunRequest["bindings"] => [
  {
    address: "authored-class-or-this#class-keyword",
    ruleSet: TOOL_RULE_SET,
    engine: "eslint",
    checkOptions: { kind: "none" },
    anchor: { kind: "keyword", keyword: "class" },
    pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
    settings: {
      pluginNamespace: "hone",
      pluginModule: "class-authoring.ts",
      rule: "no-class-authoring",
    },
    checkSettings: {},
    edition,
  },
];

const ONE_CLASS = "export class Kept {}\n";

const CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];
`;

const SUB_CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts", "sub/hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];
`;

const PACKAGES_CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts", "packages/a/hone.eslint.d.mts", "packages/b/hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];
`;

const PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`;

const SUB_PROJECTION = `import checks from "../hone.eslint.checks.mjs";
export default [...checks];
`;

const CLASS_CHECK_PROJECTED = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
  check: "class-keyword",
  ruleId: "hone/authored-class-or-this#class-keyword",
  options: [],
};

const CLASS_RULE_ID = "hone/authored-class-or-this#class-keyword";

const CLASS_CHECK_ANSWER = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
  check: "class-keyword",
} as const;

const PACKAGE_A_SLICE = `import checks from "../../hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["legacy.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`;

const PACKAGE_B_SLICE = `import checks from "../../hone.eslint.checks.mjs";
export default [...checks];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const CONFIG_WITHOUT_THE_CHECKS = `export default [{ files: ["**/*.ts"], rules: {} }];
`;

const ANSWERED_ROOT_PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`;

const ANSWERED_PACKAGE_ROOT_PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["sub/kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`;

const ANSWERED_SUB_PROJECTION = `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`;

const ELEVEN_WRITES = [
  DONE,
  DONE,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
];

const SUB_TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [{ files: ["**/*.ts"] }, ...hone];
`;

const NO_FINDINGS = {
  nativeExceptions: [],
  inapplicable: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "current",
  slices: [],
};

const CLASS_ON_LINE_1 = {
  file: "kept.ts",
  anchor: { line: 1, column: 7 },
  snippet: "export class Kept {}",
  check: "authored-class-or-this#class-keyword",
} satisfies Omit<CheckHit, "file"> & { readonly file: string };

const CLASS_ON_LINE_2 = {
  file: "kept.ts",
  anchor: { line: 2, column: 7 },
  snippet: "export class Kept {}",
  check: "authored-class-or-this#class-keyword",
} satisfies Omit<CheckHit, "file"> & { readonly file: string };

const CLASS_IN_SUB = {
  file: "sub/kept.ts",
  anchor: { line: 1, column: 7 },
  snippet: "export class Kept {}",
  check: "authored-class-or-this#class-keyword",
} satisfies Omit<CheckHit, "file"> & { readonly file: string };

const MEASURED = {
  check: "authored-class-or-this#class-keyword",
  file: "kept.ts",
} satisfies Omit<CheckMeasurement, "file"> & { readonly file: string };

const MEASURED_IN_SUB = {
  check: "authored-class-or-this#class-keyword",
  file: "sub/kept.ts",
} satisfies Omit<CheckMeasurement, "file"> & { readonly file: string };

afterAll(() => {
  scratch.removeTree({ path: SCRATCH });
});

describe.each<EslintLineRow>([
  {
    line: "eslint-10",
    toolchainModules: defaultEslintToolchainModules,
  },
  {
    line: "eslint-9",
    toolchainModules: eslint9ToolchainModules,
  },
])("the version 2 ESLint runner on real $line", (row) => {
  const reusedRuleSources = createReusedRuleSourcesPort({
    location: PEER_LOCATION,
    modules: row.toolchainModules,
  });

  it.each([
    {
      name: "reports a class in its file, position and snippet, naming its check, through a team config that spreads hone.eslint.mjs",
      folder: "class",
      config: TEAM_CONFIG,
      projection: PROJECTION,
      source: ONE_CLASS,
      report: {
        hits: [CLASS_ON_LINE_1],
        nativeExceptions: [],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports an inline disable that gives a reason after the check's id as a native exception whose text keeps the reason, beside the hit it does not remove",
      folder: "disable-with-reason",
      config: TEAM_CONFIG,
      projection: PROJECTION,
      source:
        "// eslint-disable-next-line hone/authored-class-or-this#class-keyword -- inherited from the billing module\nexport class Kept {}\n",
      report: {
        hits: [CLASS_ON_LINE_2],
        nativeExceptions: [
          {
            kind: "inline-disable",
            file: "kept.ts",
            line: 1,
            text: "// eslint-disable-next-line hone/authored-class-or-this#class-keyword -- inherited from the billing module",
            reach: "one-check",
            extent: "lines",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports an inline rule configuration written with the check's id as a native exception on that check, beside the hit it does not remove",
      folder: "inline-rule-config",
      config: TEAM_CONFIG,
      projection: PROJECTION,
      source:
        '/* eslint hone/authored-class-or-this#class-keyword: "off" */\nexport class Kept {}\n',
      report: {
        hits: [CLASS_ON_LINE_2],
        nativeExceptions: [
          {
            kind: "inline-rule-config",
            file: "kept.ts",
            line: 1,
            text: '/* eslint hone/authored-class-or-this#class-keyword: "off" */',
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports an inline disable written with a version 1 id as misnamed and suppresses nothing",
      folder: "version-1-id",
      config: TEAM_CONFIG,
      projection: PROJECTION,
      source: "// eslint-disable-next-line hone/no-class-authoring\nexport class Kept {}\n",
      report: {
        hits: [CLASS_ON_LINE_2],
        nativeExceptions: [],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [
          {
            kind: "version-1-id",
            ruleId: "hone/no-class-authoring",
            file: "kept.ts",
            line: 1,
            text: "// eslint-disable-next-line hone/no-class-authoring",
            replacedBy: ["hone/authored-class-or-this#class-keyword"],
          },
        ],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "does not call a disable misnamed when it names a real check of the catalogue that the repository has not selected",
      folder: "unselected-check",
      config: TEAM_CONFIG,
      projection: PROJECTION,
      source:
        "// eslint-disable-next-line hone/authored-class-or-this#static-members-only\nexport class Kept {}\n",
      report: {
        hits: [CLASS_ON_LINE_2],
        nativeExceptions: [],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports a global ignore over the source as a native exception on the check",
      folder: "global-ignore",
      config: `import hone from "./hone.eslint.mjs";\nexport default [{ ignores: ["kept.ts"] }, ...hone];\n`,
      projection: PROJECTION,
      source: ONE_CLASS,
      report: {
        hits: [CLASS_ON_LINE_1],
        nativeExceptions: [
          {
            kind: "ignore",
            file: "kept.ts",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports a config override of the check's rule after the projection as a native exception on that check",
      folder: "config-override",
      config: `import hone from "./hone.eslint.mjs";\nexport default [...hone, { rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n`,
      projection: PROJECTION,
      source: ONE_CLASS,
      report: {
        hits: [CLASS_ON_LINE_1],
        nativeExceptions: [
          {
            kind: "config-override",
            file: "kept.ts",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [MEASURED],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
  ] as const)("$name", async ({ folder, config, projection, source, report }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings = createBindings(firstEdition.value);
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-${folder}`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: repo }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: config }),
      fileText.write({ path: `${repo}/hone.eslint.mjs`, text: projection }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
      fileText.write({
        path: `${repo}/hone.eslint.d.mts`,
        text: eslint.boundary.declarationText,
      }),
      fileText.write({
        path: `${repo}/hone.eslint.checks.d.mts`,
        text: eslint.boundary.declarationText,
      }),
      fileText.write({ path: `${repo}/kept.ts`, text: source }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptFile.value],
      trackedPaths: [keptFile.value],
      bindings,
      answered: [],
      declaredConfigLookup: undefined,
    });

    expect([madeFiles, outcome]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      { outcome: "ok", value: report },
    ]);
  });

  it("does not report the projection's own off block over an answered file as an override", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-answered-root-file`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const declarationText = eslint.boundary.declarationText;
    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: repo }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: TEAM_CONFIG }),
      fileText.write({ path: `${repo}/hone.eslint.mjs`, text: ANSWERED_ROOT_PROJECTION }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
      fileText.write({ path: `${repo}/hone.eslint.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/hone.eslint.checks.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/kept.ts`, text: ONE_CLASS }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptFile.value],
      trackedPaths: [keptFile.value],
      bindings: createBindings(firstEdition.value),
      answered: [{ ...CLASS_CHECK_ANSWER, file: keptFile.value }],
      declaredConfigLookup: undefined,
    });

    expect([madeFiles, outcome]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      {
        outcome: "ok",
        value: { ...NO_FINDINGS, hits: [CLASS_ON_LINE_1], measured: [MEASURED] },
      },
    ]);
  });

  it("loads a TypeScript eslint.config.ts that imports a ts kind projection as ./hone.eslint.js, which imports its checks file as ./hone.eslint.checks.js, through jiti and configures the projected rule", async () => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-ts-kind`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const written = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: repo }),
      fileText.write({
        path: `${repo}/eslint.config.ts`,
        text: 'import hone from "./hone.eslint.js";\nexport default [...hone];\n',
      }),
      fileText.write({
        path: `${repo}/plugin.mjs`,
        text: 'export default { rules: { "authored-class-or-this#class-keyword": { meta: { schema: [] }, create: () => ({}) } } };\n',
      }),
      fileText.write({
        path: `${repo}/hone.eslint.checks.ts`,
        text: createChecksModuleText({
          kind: "ts",
          typedFiles: ["hone.eslint.ts", "hone.eslint.checks.ts"],
          pluginImport: "./plugin.mjs",
          namespacePluginImport: "./namespace-plugin.mjs",
          checks: [CLASS_CHECK_PROJECTED],
        }),
      }),
      fileText.write({
        path: `${repo}/hone.eslint.ts`,
        text: createChecksProjectionText({
          kind: "ts",
          checksImport: "./hone.eslint.checks.js",
          typedFiles: ["hone.eslint.ts", "hone.eslint.checks.ts"],
          testFiles: DEFAULT_TEST_FILES,
          sliceDirectory: undefined,
          checks: [CLASS_CHECK_PROJECTED],
          answered: [],
        }),
      }),
      fileText.write({ path: `${repo}/kept.ts`, text: ONE_CLASS }),
    ];
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const state = await eslint.createQueryInstance({ repoRoot: repo }).ruleState({
      file: keptFile.value,
      ruleId: "hone/authored-class-or-this#class-keyword",
    });

    expect(written).toEqual([DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN]);
    expect(state).toEqual({
      outcome: "ok",
      value: { state: "configured", severity: 2, options: [] },
    });
  });

  it("measures nothing, and lints no untracked file, when it is given no file to check", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-declaration-only`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const written = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: `${repo}/dist` }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: TEAM_CONFIG }),
      fileText.write({ path: `${repo}/hone.eslint.mjs`, text: PROJECTION }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
      fileText.write({ path: `${repo}/hone.eslint.d.mts`, text: eslint.boundary.declarationText }),
      fileText.write({
        path: `${repo}/hone.eslint.checks.d.mts`,
        text: eslint.boundary.declarationText,
      }),
      fileText.write({ path: `${repo}/dist/x.d.ts`, text: ONE_CLASS }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [],
      trackedPaths: [],
      bindings: createBindings(firstEdition.value),
      answered: [],
      declaredConfigLookup: undefined,
    });

    expect({ written, outcome }).toEqual({
      written: [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      outcome: {
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          inapplicable: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          projection: "current",
          slices: [],
        },
      },
    });
  });

  it.each([
    {
      name: "reads the root config only when the repository declares a repository-root lookup, whatever a subfolder config holds",
      folder: "repository-root-lookup",
      rootConfig: TEAM_CONFIG,
      rootProjection: PROJECTION,
      checksFile: CHECKS_FILE,
      subConfig: CONFIG_WITHOUT_THE_CHECKS,
      subProjection: SUB_PROJECTION,
      lookup: "repository-root",
      report: {
        hits: [CLASS_IN_SUB],
        nativeExceptions: [],
        measured: [MEASURED_IN_SUB],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
    {
      name: "reports a file as ignored, as version 1 does, when its broken subfolder config sits in a folder the root config ignores",
      folder: "broken-ignored-config",
      rootConfig: `import hone from "./hone.eslint.mjs";\nexport default [...hone, { ignores: ["sub/**"] }];\n`,
      rootProjection: PROJECTION,
      checksFile: CHECKS_FILE,
      subConfig: "export default [;\n",
      subProjection: SUB_PROJECTION,
      lookup: "nearest-to-file",
      report: {
        hits: [CLASS_IN_SUB],
        nativeExceptions: [
          {
            kind: "ignore",
            file: "sub/kept.ts",
            check: "authored-class-or-this#class-keyword",
          },
        ],
        measured: [MEASURED_IN_SUB],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "current",
        slices: [],
      },
    },
  ] as const)("$name", async (subfolder) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings = createBindings(firstEdition.value);
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-${subfolder.folder}`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const declarationText = eslint.boundary.declarationText;
    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: `${repo}/sub` }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: subfolder.rootConfig }),
      fileText.write({ path: `${repo}/hone.eslint.mjs`, text: subfolder.rootProjection }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: subfolder.checksFile }),
      fileText.write({ path: `${repo}/hone.eslint.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/hone.eslint.checks.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/sub/eslint.config.mjs`, text: subfolder.subConfig }),
      fileText.write({ path: `${repo}/sub/hone.eslint.mjs`, text: subfolder.subProjection }),
      fileText.write({ path: `${repo}/sub/hone.eslint.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/sub/kept.ts`, text: ONE_CLASS }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });
    const subKept = createRepoPath("sub/kept.ts");
    assert(subKept.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [subKept.value],
      trackedPaths: [subKept.value],
      bindings,
      answered: [],
      declaredConfigLookup: subfolder.lookup,
    });

    expect([madeFiles, outcome]).toEqual([
      ELEVEN_WRITES,
      { outcome: "ok", value: subfolder.report },
    ]);
  });

  it("matches an answer for a package file in that package's own hone.eslint.mjs, written relative to the package, without reporting its off block as an override", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-answered-package-file`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const declarationText = eslint.boundary.declarationText;
    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: `${repo}/sub` }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: CONFIG_WITHOUT_THE_CHECKS }),
      fileText.write({ path: `${repo}/hone.eslint.mjs`, text: ANSWERED_PACKAGE_ROOT_PROJECTION }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: SUB_CHECKS_FILE }),
      fileText.write({ path: `${repo}/hone.eslint.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/hone.eslint.checks.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/sub/eslint.config.mjs`, text: SUB_TEAM_CONFIG }),
      fileText.write({ path: `${repo}/sub/hone.eslint.mjs`, text: ANSWERED_SUB_PROJECTION }),
      fileText.write({ path: `${repo}/sub/hone.eslint.d.mts`, text: declarationText }),
      fileText.write({ path: `${repo}/sub/kept.ts`, text: ONE_CLASS }),
    ];
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });
    const tracked = everyOk({
      entries: ["eslint.config.mjs", "sub/eslint.config.mjs", "sub/kept.ts"] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");
    const [, , subKept] = tracked.value;

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [subKept],
      trackedPaths: tracked.value,
      bindings: createBindings(firstEdition.value),
      answered: [{ ...CLASS_CHECK_ANSWER, file: subKept }],
      declaredConfigLookup: "nearest-to-file",
    });

    expect([madeFiles, outcome]).toEqual([
      ELEVEN_WRITES,
      {
        outcome: "ok",
        value: { ...NO_FINDINGS, hits: [CLASS_IN_SUB], measured: [MEASURED_IN_SUB] },
      },
    ]);
  });

  it("projects one checks file at the root that three config roots import, and a slice in each package with only its own records", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-three-roots-projected`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const declaration = eslint.boundary.declarationText;
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });

    const tracked = everyOk({
      entries: [
        "eslint.config.mjs",
        "packages/a/eslint.config.mjs",
        "packages/b/eslint.config.mjs",
        "packages/a/legacy.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");
    const [, , , legacy] = tracked.value;

    const projected = await runner.project({
      ...MJS_RUN,
      repoRoot: repo,
      files: [legacy],
      trackedPaths: tracked.value,
      bindings: createBindings(firstEdition.value),
      answered: [{ ...CLASS_CHECK_ANSWER, file: legacy }],
      declaredConfigLookup: "nearest-to-file",
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: "hone.eslint.mjs",
          text: `import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["packages/a/legacy.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];
`,
        },
        { kind: "write", file: "hone.eslint.checks.mjs", text: PACKAGES_CHECKS_FILE },
        { kind: "write", file: "packages/a/hone.eslint.mjs", text: PACKAGE_A_SLICE },
        { kind: "write", file: "packages/b/hone.eslint.mjs", text: PACKAGE_B_SLICE },
        { kind: "write", file: "hone.eslint.d.mts", text: declaration },
        { kind: "write", file: "hone.eslint.checks.d.mts", text: declaration },
        { kind: "write", file: "packages/a/hone.eslint.d.mts", text: declaration },
        { kind: "write", file: "packages/b/hone.eslint.d.mts", text: declaration },
      ],
    });
  });

  it("finds the projection current over two package config roots that import the root checks file, measuring a package file through its own slice", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-package-roots-checked`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const platform = { ...RUNNER_PORTS, eslint };
    const runner = createRequestChecksRunner({
      platform,
      ports: createChecksRunnerPorts(platform),
      projectionFiles: projectionFiles.value,
    });
    const written = writePackageRoots({ repo });
    const paths = everyOk({
      entries: [
        "packages/a/eslint.config.mjs",
        "packages/b/eslint.config.mjs",
        "packages/b/kept.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [configA, configB, keptB] = paths.value;
    const request: NamedEslintRunRequest = {
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptB],
      trackedPaths: [configA, configB],
      bindings: createBindings(firstEdition.value),
      answered: [],
      declaredConfigLookup: "nearest-to-file",
    };
    const projected = await runner.project(request);
    assert(projected.outcome === "ok", "the package roots project");
    const files = projected.value;
    const applied = applyProjectionEntries({ fileText, fileRemoval, path, repoRoot: repo, files });
    assert(applied.outcome === "ok", "the projection is written");

    const outcome = await runner.run(request);

    expect({ written, outcome }).toEqual({
      written: [DONE, DONE, DONE, WRITTEN, WRITTEN, WRITTEN],
      outcome: {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: [{ ...CLASS_ON_LINE_1, file: keptB }],
          measured: [{ ...MEASURED, file: keptB }],
        },
      },
    });
  });

  it.each<{
    readonly name: string;
    readonly folder: string;
    readonly packageFolder: string;
    readonly slice: string;
    readonly file: "kept.ts" | "legacy.ts";
    readonly state: RuleState;
  }>([
    {
      name: "configures the rule on a package file from inside that package, through the root checks file its slice imports",
      folder: "three-roots-package-a-kept",
      packageFolder: "packages/a",
      slice: PACKAGE_A_SLICE,
      file: "kept.ts",
      state: { state: "configured", severity: 2, options: [] },
    },
    {
      name: "switches the rule off on a package file answered in that package's own slice, from inside that package",
      folder: "three-roots-package-a-legacy",
      packageFolder: "packages/a",
      slice: PACKAGE_A_SLICE,
      file: "legacy.ts",
      state: { state: "configured", severity: 0, options: [] },
    },
    {
      name: "configures the rule on a file of a package whose slice holds no record, from inside that package",
      folder: "three-roots-package-b-kept",
      packageFolder: "packages/b",
      slice: PACKAGE_B_SLICE,
      file: "kept.ts",
      state: { state: "configured", severity: 2, options: [] },
    },
  ])("$name", async (rule) => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-${rule.folder}`);
    const packageRoot = absolutePathSchema.parse(`${repo}/${rule.packageFolder}`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const file = createRepoPath(rule.file);
    assert(file.outcome === "ok");
    const written = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: packageRoot }),
      fileText.write({ path: `${repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
      fileText.write({ path: `${packageRoot}/eslint.config.mjs`, text: TEAM_CONFIG }),
      fileText.write({ path: `${packageRoot}/hone.eslint.mjs`, text: rule.slice }),
      fileText.write({ path: `${packageRoot}/${rule.file}`, text: ONE_CLASS }),
    ];

    const state = await eslint.createQueryInstance({ repoRoot: packageRoot }).ruleState({
      file: file.value,
      ruleId: CLASS_RULE_ID,
    });

    expect({ written, state }).toEqual({
      written: [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      state: { outcome: "ok", value: rule.state },
    });
  });
});
