import { afterAll, assert, describe, expect, it } from "vitest";

import type { NamedEslintRunRequest } from "../../src/application/ports/engine/engine-run.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../src/domain/repository/changed-files.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { Edition } from "../../src/domain/rule-set/edition-types.ts";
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

type EslintLineRow = {
  readonly line: string;
  readonly toolchainModules: EslintToolchainModules;
};

const fileText = createDefaultFileTextPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/native-overrides-integration`;

afterAll(() => {
  scratch.removeTree({ path: SCRATCH });
});

describe.each<EslintLineRow>([
  { line: "eslint-10", toolchainModules: defaultEslintToolchainModules },
  { line: "eslint-9", toolchainModules: eslint9ToolchainModules },
])("native overrides of the version 2 ESLint runner on real $line", (row) => {
  const peers = defaultEslintToolchainPeers({ installRoot: INSTALL_ROOT, installForm: "source" });

  const createRunSetup = (request: {
    readonly toolchain: EslintToolchain;
    readonly projectionFiles: EslintProjectionFiles;
  }) => {
    const reusedRuleSources = createReusedRuleSourcesPort({
      location: peers.location,
      modules: row.toolchainModules,
    });
    const eslint = createEslintPort({ toolchain: request.toolchain, reusedRuleSources });
    const platform: EslintPlatformPorts = {
      fileText,
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: createDefaultModuleLoaderPort({}),
      path,
      moduleExtension: ".ts",
      eslint,
    };
    return {
      declarationText: eslint.boundary.declarationText,
      runner: createRequestChecksRunner({
        platform,
        ports: createChecksRunnerPorts(platform),
        projectionFiles: request.projectionFiles,
      }),
    };
  };

  const writeRepo = (request: { readonly repo: string; readonly declarationText: string }) => [
    scratch.removeTree({ path: request.repo }),
    scratch.makeDirectory({ path: request.repo }),
    fileText.write({
      path: `${request.repo}/eslint.config.mjs`,
      text: 'import hone from "./hone.eslint.mjs";\nexport default [...hone, { files: ["kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "error" } }];\n',
    }),
    fileText.write({
      path: `${request.repo}/hone.eslint.mjs`,
      text: 'import checks from "./hone.eslint.checks.mjs";\nexport default [...checks,\n{ name: "hone/answered/authored-class-or-this#class-keyword", files: ["kept.ts"], rules: { "hone/authored-class-or-this#class-keyword": "off" } }];\n',
    }),
    fileText.write({
      path: `${request.repo}/hone.eslint.checks.mjs`,
      text: 'import hone from "../../../src/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];\n',
    }),
    fileText.write({ path: `${request.repo}/hone.eslint.d.mts`, text: request.declarationText }),
    fileText.write({
      path: `${request.repo}/hone.eslint.checks.d.mts`,
      text: request.declarationText,
    }),
    fileText.write({ path: `${request.repo}/kept.ts`, text: "export class Kept {}\n" }),
  ];

  const createRequest = (request: {
    readonly edition: Edition;
    readonly repo: AbsolutePath;
    readonly keptFile: RepoPath;
  }): NamedEslintRunRequest => ({
    installRoot: INSTALL_ROOT,
    uncheckedPaths: [],
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    checks: [
      {
        name: "class-keyword",
        symptom: {
          ruleSet: TOOL_RULE_SET,
          name: "authored-class-or-this",
          title: "Authored class or this",
        },
        engines: [{ name: "walker" }, { name: "eslint" }],
      },
    ],
    declaredConfigRoots: [],
    projectionKind: "mjs",
    testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    layers: [],
    generated: [],
    fixtures: [],
    repoRoot: request.repo,
    files: [request.keptFile],
    trackedPaths: [request.keptFile],
    bindings: [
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
        edition: request.edition,
      },
    ],
    answered: [
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "authored-class-or-this",
        check: "class-keyword",
        file: request.keptFile,
      },
    ],
    declaredConfigLookup: undefined,
  });

  const runReEnabledAnsweredFile = async (request: {
    readonly edition: Edition;
    readonly toolchain: EslintToolchain;
    readonly projectionFiles: EslintProjectionFiles;
    readonly keptFile: RepoPath;
  }) => {
    const setup = createRunSetup({
      toolchain: request.toolchain,
      projectionFiles: request.projectionFiles,
    });
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-re-enabled-answered`);
    const written = writeRepo({ repo, declarationText: setup.declarationText });
    const outcome = await setup.runner.run(
      createRequest({ edition: request.edition, repo, keptFile: request.keptFile }),
    );
    return { written, outcome };
  };

  it("writes every file of the repository whose answered file a later team block sets back to error", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: peers.location, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const run = await runReEnabledAnsweredFile({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      keptFile: keptFile.value,
    });

    expect(run.written).toEqual([
      { outcome: "ok", value: null },
      { outcome: "ok", value: null },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
    ]);
  });

  it("finds the projection not in effect, with no hit and no measurement, when a later team block sets an answered file back to error", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: peers.location, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const run = await runReEnabledAnsweredFile({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      keptFile: keptFile.value,
    });

    expect(run.outcome).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        projection: "not-included",
        projectionFile: "hone.eslint.mjs",
        recovery: {
          kind: "engine-instructions",
          detail:
            "the eslint configuration leaves the projection out of effect: kept.ts has a record that turns hone/authored-class-or-this#class-keyword off, but the configuration leaves hone/authored-class-or-this#class-keyword on there; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
        },
        slices: [],
      },
    });
  });
});
