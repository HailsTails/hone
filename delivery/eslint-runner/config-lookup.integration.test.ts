import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
import { applyProjectionEntries } from "../../src/application/projection/apply-projection-entries.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../src/domain/repository/changed-files.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { Edition } from "../../src/domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/rule-set-facts.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import type { EslintPlatformPorts } from "../../src/infrastructure/engines/eslint/runner/checks-runner/checks-ports.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
} from "../../src/infrastructure/engines/eslint/runner/checks-runner/checks-runner.ts";
import {
  createEslintProjectionFiles,
  type EslintProjectionFiles,
} from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import {
  createEslintPort,
  type EslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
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

const fileText = createDefaultFileTextPort({});

const fileRemoval = createDefaultFileRemovalPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/config-lookup-integration`;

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
];

const RUNNER_PORTS = {
  fileText,
  fileRemoval,
  modules: createDefaultModuleLoaderPort({}),
  path,
  moduleExtension: ".ts",
} satisfies Omit<EslintPlatformPorts, "eslint">;

const KEPT_CLASS = "export class Kept {}\n";

const BARE_CONFIG = `export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const ESLINT_10_PACKAGE = '{"name":"eslint","version":"10.11.0"}';

const ESLINT_9_PACKAGE = '{"name":"eslint","version":"9.39.5"}';

const ROOT_LINT_SCRIPT = '{"scripts":{"lint":"eslint ."}}';

const FLAGGED_LINT_SCRIPT = '{"scripts":{"lint":"eslint --flag v10_config_lookup_from_file ."}}';

const CURRENT_REPORT = {
  hits: [
    {
      file: "packages/a/x.ts",
      anchor: { line: 1, column: 7 },
      snippet: "export class Kept {}",
      check: "authored-class-or-this#class-keyword",
    },
  ],
  nativeExceptions: [],
  measured: [{ check: "authored-class-or-this#class-keyword", file: "packages/a/x.ts" }],
  inapplicable: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "current",
  slices: [],
};

afterAll(() => {
  scratch.removeTree({ path: SCRATCH });
});

describe.each([
  {
    line: "eslint-10",
    toolchainModules: defaultEslintToolchainModules,
  },
  {
    line: "eslint-9",
    toolchainModules: eslint9ToolchainModules,
  },
])(
  "the version 2 ESLint runner on real $line follows the config lookup the team's own ESLint run uses, over a monorepo with a config per package",
  (row) => {
    const MJS_RUN = {
      installRoot: INSTALL_ROOT,
      uncheckedPaths: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      checks: CHECKS,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      projectionKind: "mjs",
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
    } satisfies Partial<NamedEslintRunRequest>;

    const ROOT_PROJECTION_APPLIED = {
      outcome: "ok",
      value: [
        { path: "hone.eslint.mjs", effect: "written" },
        { path: "hone.eslint.checks.mjs", effect: "written" },
        { path: "hone.eslint.d.mts", effect: "written" },
        { path: "hone.eslint.checks.d.mts", effect: "written" },
      ],
    };

    const PACKAGE_PROJECTION_APPLIED = {
      outcome: "ok",
      value: [
        { path: "hone.eslint.mjs", effect: "written" },
        { path: "hone.eslint.checks.mjs", effect: "written" },
        { path: "packages/a/hone.eslint.mjs", effect: "written" },
        { path: "hone.eslint.d.mts", effect: "written" },
        { path: "hone.eslint.checks.d.mts", effect: "written" },
        { path: "packages/a/hone.eslint.d.mts", effect: "written" },
      ],
    };

    const MONOREPO_WRITTEN = [DONE, DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN];

    const NOT_INCLUDED_REPORT = {
      hits: [],
      nativeExceptions: [],
      measured: [],
      inapplicable: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      projection: "not-included",
      projectionFile: "hone.eslint.mjs",
      cause: {
        kind: "eslint-rule-unconfigured",
        ruleId: "hone/authored-class-or-this#class-keyword",
      },
      slices: [],
    };

    const createBindings = (edition: Edition): NamedEslintRunRequest["bindings"] => [
      {
        address: "authored-class-or-this#class-keyword",
        ruleSet: TOOL_RULE_SET,
        engine: "eslint",
        checkOptions: { kind: "piece" },
        anchor: { kind: "keyword", keyword: "class" },
        pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
        settings: {
          pluginNamespace: "hone",
          pluginModule: "class-authoring.ts",
          rule: "no-class-authoring",
        },
        settingValues: {},
        edition,
      },
    ];

    const createLineRunner = (request: {
      readonly toolchainModules: EslintToolchainModules;
      readonly toolchain: EslintToolchain;
      readonly projectionFiles: EslintProjectionFiles;
    }) => {
      const eslint = createEslintPort({
        toolchain: request.toolchain,
        reusedRuleSources: createReusedRuleSourcesPort({
          location: PEER_LOCATION,
          modules: request.toolchainModules,
        }),
      });
      const platform = { ...RUNNER_PORTS, eslint };
      return createRequestChecksRunner({
        platform,
        ports: createChecksRunnerPorts(platform),
        projectionFiles: request.projectionFiles,
      });
    };

    const writeMonorepo = (request: {
      readonly repo: string;
      readonly rootConfig: string;
      readonly packageConfig: string;
      readonly eslintPackage: string;
      readonly lintScript: string;
    }) => [
      scratch.removeTree({ path: request.repo }),
      scratch.makeDirectory({ path: `${request.repo}/packages/a` }),
      scratch.makeDirectory({ path: `${request.repo}/node_modules/eslint` }),
      fileText.write({ path: `${request.repo}/eslint.config.mjs`, text: request.rootConfig }),
      fileText.write({
        path: `${request.repo}/packages/a/eslint.config.mjs`,
        text: request.packageConfig,
      }),
      fileText.write({ path: `${request.repo}/packages/a/x.ts`, text: KEPT_CLASS }),
      fileText.write({
        path: `${request.repo}/node_modules/eslint/package.json`,
        text: request.eslintPackage,
      }),
      fileText.write({ path: `${request.repo}/package.json`, text: request.lintScript }),
    ];

    it.each([
      {
        name: "applies a package config's projection under ESLint 10.11.0 running `eslint .`",
        folder: "package-config-applied-10.11.0",
        applied: PACKAGE_PROJECTION_APPLIED,
        rootConfig: BARE_CONFIG,
        packageConfig: TEAM_CONFIG,
        eslintPackage: ESLINT_10_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
        report: CURRENT_REPORT,
      },
      {
        name: "applies a package config's projection under ESLint 9.39.5 running `eslint --flag v10_config_lookup_from_file .`",
        folder: "package-config-applied-9.39.5",
        applied: PACKAGE_PROJECTION_APPLIED,
        rootConfig: BARE_CONFIG,
        packageConfig: TEAM_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: FLAGGED_LINT_SCRIPT,
        report: CURRENT_REPORT,
      },
      {
        name: "finds no projection in effect under ESLint 9 run from the root, which loads only the root config",
        folder: "package-config-from-the-root",
        applied: ROOT_PROJECTION_APPLIED,
        rootConfig: BARE_CONFIG,
        packageConfig: TEAM_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
        report: NOT_INCLUDED_REPORT,
      },
      {
        name: "finds no projection in effect where a package config drops it under ESLint 10.11.0 running `eslint .`",
        folder: "root-config-dropped-10.11.0",
        applied: PACKAGE_PROJECTION_APPLIED,
        rootConfig: TEAM_CONFIG,
        packageConfig: BARE_CONFIG,
        eslintPackage: ESLINT_10_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
        report: NOT_INCLUDED_REPORT,
      },
      {
        name: "finds no projection in effect where a package config drops it under ESLint 9.39.5 running `eslint --flag v10_config_lookup_from_file .`",
        folder: "root-config-dropped-9.39.5",
        applied: PACKAGE_PROJECTION_APPLIED,
        rootConfig: TEAM_CONFIG,
        packageConfig: BARE_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: FLAGGED_LINT_SCRIPT,
        report: NOT_INCLUDED_REPORT,
      },
      {
        name: "applies the root config's projection to every package under ESLint 9 run from the root",
        folder: "root-config-from-the-root",
        applied: ROOT_PROJECTION_APPLIED,
        rootConfig: TEAM_CONFIG,
        packageConfig: BARE_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
        report: CURRENT_REPORT,
      },
    ])("$name", async (team) => {
      const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-${team.folder}`);
      const toolchain = await loadEslintToolchain({
        peers: { location: PEER_LOCATION, modules: row.toolchainModules },
      });
      assert(toolchain.outcome === "ok", "the toolchain loads");
      const projectionFiles = createEslintProjectionFiles();
      const runner = createLineRunner({
        toolchainModules: row.toolchainModules,
        toolchain: toolchain.value,
        projectionFiles,
      });
      const edition = createEdition("1");
      assert(edition.outcome === "ok");
      const written = writeMonorepo({ repo, ...team });
      const checkedFile = createRepoPath("packages/a/x.ts");
      assert(checkedFile.outcome === "ok");
      const tracked = everyOk({
        entries: ["package.json", "packages/a/eslint.config.mjs", "packages/a/legacy.ts"] as const,
        resolve: createRepoPath,
      });
      assert(tracked.outcome === "ok");
      const request: NamedEslintRunRequest = {
        ...MJS_RUN,
        repoRoot: repo,
        files: [checkedFile.value],
        trackedPaths: [checkedFile.value, ...tracked.value],
        bindings: createBindings(edition.value),
        answered: [],
      };
      const projected = await runner.project(request);
      assert(projected.outcome === "ok", "the repository projects");
      const applied = applyProjectionEntries({
        fileText,
        fileRemoval,
        path,
        repoRoot: repo,
        files: projected.value,
      });

      const outcome = await runner.run(request);

      expect({ written, applied, outcome }).toEqual({
        applied: team.applied,
        written: MONOREPO_WRITTEN,
        outcome: { outcome: "ok", value: team.report },
      });
    });
  },
);
