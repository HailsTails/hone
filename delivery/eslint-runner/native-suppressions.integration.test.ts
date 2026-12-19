import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../src/domain/repository/changed-files.ts";
import { repoPathOf } from "../../src/domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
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

const SCRATCH = `${INSTALL_ROOT}/artefacts/native-suppressions-integration`;

const PEER_LOCATION = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
}).location;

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

const CHECK_NAME = "authored-class-or-this#class-keyword";

const CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/${CHECK_NAME}": "error" } }];
`;

const PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const ONE_CLASS = "export class Kept {}\n";

const PLAIN = "export const plain = 1;\n";

const NO_FINDINGS = {
  inapplicable: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "current",
  slices: [],
};

const createSuppressions = (request: { readonly file: string }): string => `{
  "${request.file}": {
    "hone/${CHECK_NAME}": {
      "count": 1
    }
  }
}
`;

const writeSuppressions = (request: {
  readonly repository: string;
  readonly location: string;
  readonly file: string;
}) =>
  fileText.write({
    path: `${request.repository}/${request.location}`,
    text: createSuppressions({ file: request.file }),
  });

const createClassHit = (request: { readonly file: string }) => ({
  file: request.file,
  anchor: { line: 1, column: 7 },
  snippet: "export class Kept {}",
  check: CHECK_NAME,
});

const createMeasured = (request: { readonly file: string }) => ({
  check: CHECK_NAME,
  file: request.file,
});

const createSuppressionEntry = (request: { readonly file: string; readonly location: string }) => ({
  kind: "suppression-entry",
  file: request.file,
  check: CHECK_NAME,
  location: request.location,
});

const runRepository = (request: {
  readonly toolchainModules: EslintToolchainModules;
  readonly toolchain: EslintToolchain;
  readonly projectionFiles: EslintProjectionFiles;
  readonly edition: Edition;
  readonly repository: AbsolutePath;
  readonly checked: readonly RepoPath[];
  readonly tracked: readonly RepoPath[];
}) => {
  const reusedRuleSources = createReusedRuleSourcesPort({
    location: PEER_LOCATION,
    modules: request.toolchainModules,
  });
  const eslint = createEslintPort({ toolchain: request.toolchain, reusedRuleSources });
  const platform = { ...RUNNER_PORTS, eslint };
  const runner = createRequestChecksRunner({
    platform,
    ports: createChecksRunnerPorts(platform),
    projectionFiles: request.projectionFiles,
  });
  const bindings: NamedEslintRunRequest["bindings"] = [
    {
      address: CHECK_NAME,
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
  ];
  const declarationText = eslint.boundary.declarationText;
  fileText.write({ path: `${request.repository}/eslint.config.mjs`, text: TEAM_CONFIG });
  fileText.write({ path: `${request.repository}/hone.eslint.mjs`, text: PROJECTION });
  fileText.write({ path: `${request.repository}/hone.eslint.checks.mjs`, text: CHECKS_FILE });
  fileText.write({ path: `${request.repository}/hone.eslint.d.mts`, text: declarationText });
  fileText.write({ path: `${request.repository}/hone.eslint.checks.d.mts`, text: declarationText });
  return runner.run({
    ...MJS_RUN,
    repoRoot: request.repository,
    files: request.checked,
    trackedPaths: request.tracked,
    bindings,
  });
};

afterAll(() => {
  scratch.removeTree({ path: SCRATCH });
});

describe.each([
  { line: "eslint-10", toolchainModules: defaultEslintToolchainModules },
  { line: "eslint-9", toolchainModules: eslint9ToolchainModules },
])("eslint-suppressions.json files and lint scripts read by the named run on real $line", (row) => {
  it("reports an entry in the default eslint-suppressions.json as a suppression-entry", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-default`);
    const hitFile = repoPathOf("supp/a.ts");
    scratch.removeTree({ path: repository });
    scratch.makeDirectory({ path: `${repository}/supp` });
    writeSuppressions({ repository, location: "eslint-suppressions.json", file: "supp/a.ts" });
    fileText.write({ path: `${repository}/supp/a.ts`, text: ONE_CLASS });

    const repositoryRun = await runRepository({
      toolchainModules: row.toolchainModules,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      edition: edition.value,
      repository,
      checked: [hitFile],
      tracked: [repoPathOf("eslint-suppressions.json"), hitFile],
    });

    expect(repositoryRun).toEqual({
      outcome: "ok",
      value: {
        ...NO_FINDINGS,
        hits: [createClassHit({ file: "supp/a.ts" })],
        measured: [createMeasured({ file: "supp/a.ts" })],
        nativeExceptions: [
          createSuppressionEntry({ file: "supp/a.ts", location: "eslint-suppressions.json" }),
        ],
      },
    });
  });

  it("reports entries in suppressions files a package.json script names in space and equals form, a dormant one included", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-scripted`);
    const hitFile = repoPathOf("supp/b.ts");
    const cleanFile = repoPathOf("supp/clean.ts");
    scratch.removeTree({ path: repository });
    scratch.makeDirectory({ path: `${repository}/custom` });
    scratch.makeDirectory({ path: `${repository}/supp` });
    fileText.write({
      path: `${repository}/package.json`,
      text: '{"name":"consumer","scripts":{"lint":"eslint --suppressions-location custom/supp.json .","lint2":"eslint --suppressions-location=custom/supp2.json ."}}',
    });
    writeSuppressions({ repository, location: "custom/supp.json", file: "supp/b.ts" });
    writeSuppressions({ repository, location: "custom/supp2.json", file: "supp/clean.ts" });
    fileText.write({ path: `${repository}/supp/b.ts`, text: ONE_CLASS });
    fileText.write({ path: `${repository}/supp/clean.ts`, text: PLAIN });

    const repositoryRun = await runRepository({
      toolchainModules: row.toolchainModules,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      edition: edition.value,
      repository,
      checked: [hitFile, cleanFile],
      tracked: [
        repoPathOf("package.json"),
        repoPathOf("custom/supp.json"),
        repoPathOf("custom/supp2.json"),
        hitFile,
        cleanFile,
      ],
    });

    expect(repositoryRun).toEqual({
      outcome: "ok",
      value: {
        ...NO_FINDINGS,
        hits: [createClassHit({ file: "supp/b.ts" })],
        measured: [
          createMeasured({ file: "supp/b.ts" }),
          createMeasured({ file: "supp/clean.ts" }),
        ],
        nativeExceptions: [
          createSuppressionEntry({ file: "supp/b.ts", location: "custom/supp.json" }),
          createSuppressionEntry({ file: "supp/clean.ts", location: "custom/supp2.json" }),
        ],
      },
    });
  });

  it("reports an entry in a nested tracked eslint-suppressions.json against its own directory", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-nested`);
    const hitFile = repoPathOf("packages/a/src/n.ts");
    scratch.removeTree({ path: repository });
    scratch.makeDirectory({ path: `${repository}/packages/a/src` });
    writeSuppressions({
      repository,
      location: "packages/a/eslint-suppressions.json",
      file: "src/n.ts",
    });
    fileText.write({ path: `${repository}/packages/a/src/n.ts`, text: ONE_CLASS });

    const repositoryRun = await runRepository({
      toolchainModules: row.toolchainModules,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      edition: edition.value,
      repository,
      checked: [hitFile],
      tracked: [repoPathOf("packages/a/eslint-suppressions.json"), hitFile],
    });

    expect(repositoryRun).toEqual({
      outcome: "ok",
      value: {
        ...NO_FINDINGS,
        hits: [createClassHit({ file: "packages/a/src/n.ts" })],
        measured: [createMeasured({ file: "packages/a/src/n.ts" })],
        nativeExceptions: [
          createSuppressionEntry({
            file: "packages/a/src/n.ts",
            location: "packages/a/eslint-suppressions.json",
          }),
        ],
      },
    });
  });

  it("reports each command-line option that weakens the run, and neither one that changes nothing ESLint already does nor a rule id that merely extends the selected one", async () => {
    const createScriptOption = (request: { readonly script: string; readonly option: string }) => ({
      kind: "command-line-option",
      check: CHECK_NAME,
      location: "package.json",
      script: request.script,
      option: request.option,
      cause: { kind: "weakens-run" },
    });
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-command-line-options`);
    const plainFile = repoPathOf("src/plain.ts");
    scratch.removeTree({ path: repository });
    scratch.makeDirectory({ path: `${repository}/src` });
    fileText.write({
      path: `${repository}/package.json`,
      text: `{"name":"consumer","scripts":{"lint":"eslint --rule 'hone/authored-class-or-this#class-keyword: off' --ignore-pattern 'dormant/**' -c alt.config.mjs src","lint:suppress":"eslint --suppress-all --suppress-rule hone/authored-class-or-this#class-keyword src","lint:extended":"eslint --rule 'hone/authored-class-or-this#class-keyword-x: off' src","lint:resolved":"eslint -c eslint.config.mjs --ignore-pattern 'gen/**' src","lint:hidden":"eslint --ignore-pattern 'src/**' ."}}`,
    });
    fileText.write({ path: `${repository}/src/plain.ts`, text: PLAIN });

    const repositoryRun = await runRepository({
      toolchainModules: row.toolchainModules,
      toolchain: toolchain.value,
      projectionFiles: projectionFiles.value,
      edition: edition.value,
      repository,
      checked: [plainFile],
      tracked: [repoPathOf("package.json"), plainFile],
    });

    expect(repositoryRun).toEqual({
      outcome: "ok",
      value: {
        ...NO_FINDINGS,
        hits: [],
        measured: [createMeasured({ file: "src/plain.ts" })],
        nativeExceptions: [
          createScriptOption({
            script: "lint",
            option: "--rule hone/authored-class-or-this#class-keyword: off",
          }),
          createScriptOption({ script: "lint", option: "-c alt.config.mjs" }),
          createScriptOption({ script: "lint:suppress", option: "--suppress-all" }),
          createScriptOption({
            script: "lint:suppress",
            option: "--suppress-rule hone/authored-class-or-this#class-keyword",
          }),
          createScriptOption({ script: "lint:hidden", option: "--ignore-pattern src/**" }),
        ],
      },
    });
  });
});
