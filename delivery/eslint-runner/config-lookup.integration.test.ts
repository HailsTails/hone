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

const CLASS_CHECK_ANSWER = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
  check: "class-keyword",
} as const;

const KEPT_CLASS = "export class Kept {}\n";

const BARE_CONFIG = `export default [{ files: ["**/*.{ts,tsx,mts,cts}"] }];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const ESLINT_9_PACKAGE = '{"name":"eslint","version":"9.39.5"}';

const ROOT_LINT_SCRIPT = '{"scripts":{"lint":"eslint ."}}';

const NEAREST_LOOKUP_TEAMS = [
  {
    version: "10.11.0",
    lintCommand: "eslint .",
    eslintPackage: '{"name":"eslint","version":"10.11.0"}',
    lintScript: ROOT_LINT_SCRIPT,
  },
  {
    version: "9.39.5",
    lintCommand: "eslint --flag v10_config_lookup_from_file .",
    eslintPackage: ESLINT_9_PACKAGE,
    lintScript: '{"scripts":{"lint":"eslint --flag v10_config_lookup_from_file ."}}',
  },
];

const MONOREPO_TRACKED = [
  "packages/a/x.ts",
  "package.json",
  "packages/a/eslint.config.mjs",
  "packages/a/legacy.ts",
] as const;

const MONOREPO_WRITTEN = [DONE, DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN];

const NOT_INCLUDED_REPORT = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "not-included",
  projectionFile: "hone.eslint.mjs",
  recovery: { kind: "engine-instructions", detail: expect.any(String) },
  slices: [],
};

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
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "current",
  slices: [],
};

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
    it.each(NEAREST_LOOKUP_TEAMS)(
      "applies a package config's projection under ESLint $version running `$lintCommand`",
      async (team) => {
        const repo = absolutePathSchema.parse(
          `${SCRATCH}/${row.line}-package-config-applied-${team.version}`,
        );
        const toolchain = await loadEslintToolchain({
          peers: { location: PEER_LOCATION, modules: row.toolchainModules },
        });
        assert(toolchain.outcome === "ok", "the toolchain loads");
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const runner = createLineRunner({
          toolchainModules: row.toolchainModules,
          toolchain: toolchain.value,
          projectionFiles: projectionFiles.value,
        });
        const tracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
        assert(tracked.outcome === "ok", "the monorepo paths resolve");
        const edition = createEdition("1");
        assert(edition.outcome === "ok");
        const [packageFile, , , legacy] = tracked.value;
        const written = writeMonorepo({
          repo,
          rootConfig: BARE_CONFIG,
          packageConfig: TEAM_CONFIG,
          eslintPackage: team.eslintPackage,
          lintScript: team.lintScript,
        });
        const request: NamedEslintRunRequest = {
          ...MJS_RUN,
          repoRoot: repo,
          files: [packageFile],
          trackedPaths: tracked.value,
          bindings: createBindings(edition.value),
          answered: [{ ...CLASS_CHECK_ANSWER, file: legacy }],
        };

        const projected = await runner.project(request);
        assert(projected.outcome === "ok", "the package roots project");
        const applied = applyProjectionEntries({
          fileText,
          fileRemoval,
          path,
          repoRoot: repo,
          files: projected.value,
        });
        assert(applied.outcome === "ok", "the projection is written");
        const outcome = await runner.run(request);

        expect({ written, outcome }).toEqual({
          written: MONOREPO_WRITTEN,
          outcome: { outcome: "ok", value: CURRENT_REPORT },
        });
      },
    );

    it("finds no projection in effect under ESLint 9 run from the root, which loads only the root config", async () => {
      const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-package-config-from-the-root`);
      const toolchain = await loadEslintToolchain({
        peers: { location: PEER_LOCATION, modules: row.toolchainModules },
      });
      assert(toolchain.outcome === "ok", "the toolchain loads");
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const runner = createLineRunner({
        toolchainModules: row.toolchainModules,
        toolchain: toolchain.value,
        projectionFiles: projectionFiles.value,
      });
      const tracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(tracked.outcome === "ok", "the monorepo paths resolve");
      const edition = createEdition("1");
      assert(edition.outcome === "ok");
      const [packageFile, , , legacy] = tracked.value;
      const written = writeMonorepo({
        repo,
        rootConfig: BARE_CONFIG,
        packageConfig: TEAM_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
      });
      const request: NamedEslintRunRequest = {
        ...MJS_RUN,
        repoRoot: repo,
        files: [packageFile],
        trackedPaths: tracked.value,
        bindings: createBindings(edition.value),
        answered: [{ ...CLASS_CHECK_ANSWER, file: legacy }],
      };

      const projected = await runner.project(request);
      assert(projected.outcome === "ok", "the root projects");
      const applied = applyProjectionEntries({
        fileText,
        fileRemoval,
        path,
        repoRoot: repo,
        files: projected.value,
      });
      assert(applied.outcome === "ok", "the projection is written");
      const outcome = await runner.run(request);

      expect({ written, outcome }).toEqual({
        written: MONOREPO_WRITTEN,
        outcome: { outcome: "ok", value: NOT_INCLUDED_REPORT },
      });
    });

    it.each(NEAREST_LOOKUP_TEAMS)(
      "finds no projection in effect where a package config drops it under ESLint $version running `$lintCommand`",
      async (team) => {
        const repo = absolutePathSchema.parse(
          `${SCRATCH}/${row.line}-root-config-dropped-${team.version}`,
        );
        const toolchain = await loadEslintToolchain({
          peers: { location: PEER_LOCATION, modules: row.toolchainModules },
        });
        assert(toolchain.outcome === "ok", "the toolchain loads");
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const runner = createLineRunner({
          toolchainModules: row.toolchainModules,
          toolchain: toolchain.value,
          projectionFiles: projectionFiles.value,
        });
        const tracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
        assert(tracked.outcome === "ok", "the monorepo paths resolve");
        const edition = createEdition("1");
        assert(edition.outcome === "ok");
        const [packageFile] = tracked.value;
        const written = writeMonorepo({
          repo,
          rootConfig: TEAM_CONFIG,
          packageConfig: BARE_CONFIG,
          eslintPackage: team.eslintPackage,
          lintScript: team.lintScript,
        });
        const request: NamedEslintRunRequest = {
          ...MJS_RUN,
          repoRoot: repo,
          files: [packageFile],
          trackedPaths: tracked.value,
          bindings: createBindings(edition.value),
          answered: [],
        };

        const projected = await runner.project(request);
        assert(projected.outcome === "ok", "the package roots project");
        const applied = applyProjectionEntries({
          fileText,
          fileRemoval,
          path,
          repoRoot: repo,
          files: projected.value,
        });
        assert(applied.outcome === "ok", "the projection is written");
        const outcome = await runner.run(request);

        expect({ written, outcome }).toEqual({
          written: MONOREPO_WRITTEN,
          outcome: { outcome: "ok", value: NOT_INCLUDED_REPORT },
        });
      },
    );

    it("applies the root config's projection to every package under ESLint 9 run from the root", async () => {
      const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-root-config-from-the-root`);
      const toolchain = await loadEslintToolchain({
        peers: { location: PEER_LOCATION, modules: row.toolchainModules },
      });
      assert(toolchain.outcome === "ok", "the toolchain loads");
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const runner = createLineRunner({
        toolchainModules: row.toolchainModules,
        toolchain: toolchain.value,
        projectionFiles: projectionFiles.value,
      });
      const tracked = everyOk({ entries: MONOREPO_TRACKED, resolve: createRepoPath });
      assert(tracked.outcome === "ok", "the monorepo paths resolve");
      const edition = createEdition("1");
      assert(edition.outcome === "ok");
      const [packageFile] = tracked.value;
      const written = writeMonorepo({
        repo,
        rootConfig: TEAM_CONFIG,
        packageConfig: BARE_CONFIG,
        eslintPackage: ESLINT_9_PACKAGE,
        lintScript: ROOT_LINT_SCRIPT,
      });
      const request: NamedEslintRunRequest = {
        ...MJS_RUN,
        repoRoot: repo,
        files: [packageFile],
        trackedPaths: tracked.value,
        bindings: createBindings(edition.value),
        answered: [],
      };

      const projected = await runner.project(request);
      assert(projected.outcome === "ok", "the root projects");
      const applied = applyProjectionEntries({
        fileText,
        fileRemoval,
        path,
        repoRoot: repo,
        files: projected.value,
      });
      assert(applied.outcome === "ok", "the projection is written");
      const outcome = await runner.run(request);

      expect({ written, outcome }).toEqual({
        written: MONOREPO_WRITTEN,
        outcome: { outcome: "ok", value: CURRENT_REPORT },
      });
    });
  },
);
