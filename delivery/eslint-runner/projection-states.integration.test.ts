import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../src/domain/repository/changed-files.ts";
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

const fileText = createDefaultFileTextPort({});

const fileRemoval = createDefaultFileRemovalPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/projection-states-integration`;

const PEER_LOCATION = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
}).location;

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const NO_FINDINGS = {
  nativeExceptions: [],
  inapplicable: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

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
  projectionKind: "mjs",
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  answered: [],
  declaredConfigLookup: undefined,
} satisfies Partial<NamedEslintRunRequest>;

const createBindings = (edition: Edition): NamedEslintRunRequest["bindings"] => {
  return [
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
      checkSettings: {},
      edition,
    },
  ];
};

const createRunner = (request: {
  readonly row: { readonly line: string; readonly toolchainModules: EslintToolchainModules };
  readonly toolchain: EslintToolchain;
  readonly projectionFiles: EslintProjectionFiles;
}) => {
  const reusedRuleSources = createReusedRuleSourcesPort({
    location: PEER_LOCATION,
    modules: request.row.toolchainModules,
  });
  const eslint = createEslintPort({ toolchain: request.toolchain, reusedRuleSources });
  const platform = { ...RUNNER_PORTS, eslint };
  const runner = createRequestChecksRunner({
    platform,
    ports: createChecksRunnerPorts(platform),
    projectionFiles: request.projectionFiles,
  });
  return { eslint, runner };
};

const KEPT_CLASS = "export class Kept {}\n";

const UNPROJECTED_CONFIG = `export default [{ files: ["**/*.ts"], rules: {} }];
`;

const CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];
`;

const writeProjectedRepository = (request: {
  readonly repo: string;
  readonly teamConfig: string;
  readonly projectionText: string;
  readonly declarationText: string;
}) => [
  scratch.removeTree({ path: request.repo }),
  scratch.makeDirectory({ path: request.repo }),
  fileText.write({ path: `${request.repo}/eslint.config.mjs`, text: request.teamConfig }),
  fileText.write({ path: `${request.repo}/hone.eslint.mjs`, text: request.projectionText }),
  fileText.write({ path: `${request.repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
  fileText.write({ path: `${request.repo}/hone.eslint.d.mts`, text: request.declarationText }),
  fileText.write({
    path: `${request.repo}/hone.eslint.checks.d.mts`,
    text: request.declarationText,
  }),
  fileText.write({ path: `${request.repo}/kept.ts`, text: KEPT_CLASS }),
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
])("the version 2 ESLint runner's projection states on real $line", (row) => {
  it("reports the projection missing when it was never generated", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const bindings = createBindings(edition.value);
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-projection-missing`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const { runner } = createRunner({
      row,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
    });
    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: repo }),
      fileText.write({ path: `${repo}/eslint.config.mjs`, text: UNPROJECTED_CONFIG }),
      fileText.write({ path: `${repo}/kept.ts`, text: KEPT_CLASS }),
    ];
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptFile.value],
      trackedPaths: [keptFile.value],
      bindings,
    });

    expect([madeFiles, outcome]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN],
      {
        outcome: "ok",
        value: {
          hits: [],
          ...NO_FINDINGS,
          measured: [],
          projection: "missing",
          projectionFile: "hone.eslint.mjs",
          slices: [
            { file: "hone.eslint.checks.mjs", state: "missing" },
            { file: "hone.eslint.d.mts", state: "missing" },
            { file: "hone.eslint.checks.d.mts", state: "missing" },
          ],
        },
      },
    ]);
  });

  it("reports the projection out-of-date when it was hand-edited", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const bindings = createBindings(edition.value);
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-projection-hand-edited`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const { eslint, runner } = createRunner({
      row,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
    });
    const madeFiles = writeProjectedRepository({
      repo,
      teamConfig: `import hone from "./hone.eslint.mjs";
export default [...hone];
`,
      projectionText: `import checks from "./hone.eslint.checks.mjs";
export default [...checks, { name: "hand-edited", rules: {} }];
`,
      declarationText: eslint.boundary.declarationText,
    });
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptFile.value],
      trackedPaths: [keptFile.value],
      bindings,
    });

    expect([madeFiles, outcome]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      {
        outcome: "ok",
        value: {
          hits: [
            {
              file: "kept.ts",
              anchor: { line: 1, column: 7 },
              snippet: "export class Kept {}",
              check: "authored-class-or-this#class-keyword",
            },
          ],
          ...NO_FINDINGS,
          measured: [{ check: "authored-class-or-this#class-keyword", file: "kept.ts" }],
          projection: "out-of-date",
          projectionFile: "hone.eslint.mjs",
          slices: [],
        },
      },
    ]);
  });

  it("reports no projection in effect when the team config does not import the projection", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const bindings = createBindings(edition.value);
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-projection-not-imported`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const { eslint, runner } = createRunner({
      row,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
    });
    const madeFiles = writeProjectedRepository({
      repo,
      teamConfig: UNPROJECTED_CONFIG,
      projectionText: `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`,
      declarationText: eslint.boundary.declarationText,
    });
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [keptFile.value],
      trackedPaths: [keptFile.value],
      bindings,
    });

    expect([madeFiles, outcome]).toEqual([
      [DONE, DONE, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN],
      {
        outcome: "ok",
        value: {
          hits: [],
          ...NO_FINDINGS,
          measured: [],
          projection: "not-included",
          projectionFile: "hone.eslint.mjs",
          recovery: {
            kind: "engine-instructions",
            detail:
              "the eslint configuration leaves the projection out of effect: no file under check has hone/authored-class-or-this#class-keyword configured; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
          },
          slices: [],
        },
      },
    ]);
  });
});
