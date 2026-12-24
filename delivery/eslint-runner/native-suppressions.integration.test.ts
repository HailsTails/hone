import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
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
  unprojectedFolders: [],
  misnamedRuleIds: [],
  projection: "current",
  slices: [],
};

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const FIVE_WRITTEN = [WRITTEN, WRITTEN, WRITTEN, WRITTEN, WRITTEN];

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

const createClassHit = (request: { readonly file: RepoPath }) => ({
  file: request.file,
  anchor: { line: 1, column: 7 },
  snippet: "export class Kept {}",
  check: CHECK_NAME,
});

const createMeasured = (request: { readonly file: RepoPath }) => ({
  check: CHECK_NAME,
  file: request.file,
});

const createSuppressionEntry = (request: {
  readonly file: RepoPath;
  readonly location: string;
}) => ({
  kind: "suppression-entry",
  file: request.file,
  check: CHECK_NAME,
  location: request.location,
});

const createBindings = (edition: Edition): NamedEslintRunRequest["bindings"] => [
  {
    address: CHECK_NAME,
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

const writeRepository = (request: {
  readonly repository: AbsolutePath;
  readonly folder: string;
  readonly declarationText: string;
}) => ({
  scratch: [
    scratch.removeTree({ path: request.repository }),
    scratch.makeDirectory({ path: `${request.repository}/${request.folder}` }),
  ],
  config: [
    fileText.write({ path: `${request.repository}/eslint.config.mjs`, text: TEAM_CONFIG }),
    fileText.write({ path: `${request.repository}/hone.eslint.mjs`, text: PROJECTION }),
    fileText.write({ path: `${request.repository}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
    fileText.write({
      path: `${request.repository}/hone.eslint.d.mts`,
      text: request.declarationText,
    }),
    fileText.write({
      path: `${request.repository}/hone.eslint.checks.d.mts`,
      text: request.declarationText,
    }),
  ],
});

afterAll(() => {
  scratch.removeTree({ path: SCRATCH });
});

describe.each([
  { line: "eslint-10", toolchainModules: defaultEslintToolchainModules },
  { line: "eslint-9", toolchainModules: eslint9ToolchainModules },
])("eslint-suppressions.json files and lint scripts read by the named run on real $line", (row) => {
  const peers = { location: PEER_LOCATION, modules: row.toolchainModules };

  const createLineRunner = (request: {
    readonly toolchain: EslintToolchain;
    readonly projection: EslintProjectionFiles;
  }) => {
    const reusedRuleSources = createReusedRuleSourcesPort({
      location: PEER_LOCATION,
      modules: row.toolchainModules,
    });
    const eslint = createEslintPort({ toolchain: request.toolchain, reusedRuleSources });
    const platform = { ...RUNNER_PORTS, eslint };
    return {
      declarationText: eslint.boundary.declarationText,
      runner: createRequestChecksRunner({
        platform,
        ports: createChecksRunnerPorts(platform),
        projectionFiles: request.projection,
      }),
    };
  };

  const createScriptOption = (request: { readonly script: string; readonly option: string }) => ({
    kind: "command-line-option",
    check: CHECK_NAME,
    location: "package.json",
    script: request.script,
    option: request.option,
    cause: { kind: "weakens-run" },
  });

  it("reports an entry in the default eslint-suppressions.json as a suppression-entry", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projection = createEslintProjectionFiles();
    assert(projection.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-default`);
    const hitFile = createRepoPath("supp/a.ts");
    assert(hitFile.outcome === "ok");
    const suppressionsFile = createRepoPath("eslint-suppressions.json");
    assert(suppressionsFile.outcome === "ok");
    const setup = createLineRunner({ toolchain: toolchain.value, projection: projection.value });
    const written = {
      ...writeRepository({ repository, folder: "supp", declarationText: setup.declarationText }),
      files: [
        writeSuppressions({ repository, location: suppressionsFile.value, file: hitFile.value }),
        fileText.write({ path: `${repository}/${hitFile.value}`, text: ONE_CLASS }),
      ],
    };

    const repositoryRun = await setup.runner.run({
      ...MJS_RUN,
      repoRoot: repository,
      files: [hitFile.value],
      trackedPaths: [suppressionsFile.value, hitFile.value],
      bindings: createBindings(edition.value),
    });

    expect({ written, repositoryRun }).toEqual({
      written: { scratch: [DONE, DONE], config: FIVE_WRITTEN, files: [WRITTEN, WRITTEN] },
      repositoryRun: {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: [createClassHit({ file: hitFile.value })],
          measured: [createMeasured({ file: hitFile.value })],
          nativeExceptions: [
            createSuppressionEntry({ file: hitFile.value, location: suppressionsFile.value }),
          ],
        },
      },
    });
  });

  it("reports entries in suppressions files a package.json script names in space and equals form, a dormant one included", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projection = createEslintProjectionFiles();
    assert(projection.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-scripted`);
    const hitFile = createRepoPath("supp/b.ts");
    assert(hitFile.outcome === "ok");
    const cleanFile = createRepoPath("supp/clean.ts");
    assert(cleanFile.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const listedFile = createRepoPath("supp/listed.json");
    assert(listedFile.outcome === "ok");
    const dormantFile = createRepoPath("supp/dormant.json");
    assert(dormantFile.outcome === "ok");
    const setup = createLineRunner({ toolchain: toolchain.value, projection: projection.value });
    const written = {
      ...writeRepository({ repository, folder: "supp", declarationText: setup.declarationText }),
      files: [
        fileText.write({
          path: `${repository}/package.json`,
          text: '{"name":"consumer","scripts":{"lint":"eslint --suppressions-location supp/listed.json .","lint2":"eslint --suppressions-location=supp/dormant.json ."}}',
        }),
        writeSuppressions({ repository, location: listedFile.value, file: hitFile.value }),
        writeSuppressions({ repository, location: dormantFile.value, file: cleanFile.value }),
        fileText.write({ path: `${repository}/${hitFile.value}`, text: ONE_CLASS }),
        fileText.write({ path: `${repository}/${cleanFile.value}`, text: PLAIN }),
      ],
    };

    const repositoryRun = await setup.runner.run({
      ...MJS_RUN,
      repoRoot: repository,
      files: [hitFile.value, cleanFile.value],
      trackedPaths: [
        packageFile.value,
        listedFile.value,
        dormantFile.value,
        hitFile.value,
        cleanFile.value,
      ],
      bindings: createBindings(edition.value),
    });

    expect({ written, repositoryRun }).toEqual({
      written: { scratch: [DONE, DONE], config: FIVE_WRITTEN, files: FIVE_WRITTEN },
      repositoryRun: {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: [createClassHit({ file: hitFile.value })],
          measured: [
            createMeasured({ file: hitFile.value }),
            createMeasured({ file: cleanFile.value }),
          ],
          nativeExceptions: [
            createSuppressionEntry({ file: hitFile.value, location: listedFile.value }),
            createSuppressionEntry({ file: cleanFile.value, location: dormantFile.value }),
          ],
        },
      },
    });
  });

  it("reports an entry in a nested tracked eslint-suppressions.json against its own directory", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projection = createEslintProjectionFiles();
    assert(projection.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-suppression-nested`);
    const hitFile = createRepoPath("packages/a/src/n.ts");
    assert(hitFile.outcome === "ok");
    const suppressionsFile = createRepoPath("packages/a/eslint-suppressions.json");
    assert(suppressionsFile.outcome === "ok");
    const setup = createLineRunner({ toolchain: toolchain.value, projection: projection.value });
    const written = {
      ...writeRepository({
        repository,
        folder: "packages/a/src",
        declarationText: setup.declarationText,
      }),
      files: [
        writeSuppressions({
          repository,
          location: suppressionsFile.value,
          file: "src/n.ts",
        }),
        fileText.write({ path: `${repository}/${hitFile.value}`, text: ONE_CLASS }),
      ],
    };

    const repositoryRun = await setup.runner.run({
      ...MJS_RUN,
      repoRoot: repository,
      files: [hitFile.value],
      trackedPaths: [suppressionsFile.value, hitFile.value],
      bindings: createBindings(edition.value),
    });

    expect({ written, repositoryRun }).toEqual({
      written: { scratch: [DONE, DONE], config: FIVE_WRITTEN, files: [WRITTEN, WRITTEN] },
      repositoryRun: {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: [createClassHit({ file: hitFile.value })],
          measured: [createMeasured({ file: hitFile.value })],
          nativeExceptions: [
            createSuppressionEntry({
              file: hitFile.value,
              location: suppressionsFile.value,
            }),
          ],
        },
      },
    });
  });

  it("reports each command-line option that weakens the run, and neither one that changes nothing ESLint already does nor a rule id that merely extends the selected one", async () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const projection = createEslintProjectionFiles();
    assert(projection.outcome === "ok");
    const repository = absolutePathSchema.parse(`${SCRATCH}/${row.line}-command-line-options`);
    const plainFile = createRepoPath("src/plain.ts");
    assert(plainFile.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const setup = createLineRunner({ toolchain: toolchain.value, projection: projection.value });
    const written = {
      ...writeRepository({ repository, folder: "src", declarationText: setup.declarationText }),
      files: [
        fileText.write({
          path: `${repository}/package.json`,
          text: `{"name":"consumer","scripts":{"lint":"eslint --rule 'hone/authored-class-or-this#class-keyword: off' --ignore-pattern 'dormant/**' -c alt.config.mjs src","lint:suppress":"eslint --suppress-all --suppress-rule hone/authored-class-or-this#class-keyword src","lint:extended":"eslint --rule 'hone/authored-class-or-this#class-keyword-x: off' src","lint:resolved":"eslint -c eslint.config.mjs --ignore-pattern 'gen/**' src","lint:hidden":"eslint --ignore-pattern 'src/**' ."}}`,
        }),
        fileText.write({ path: `${repository}/${plainFile.value}`, text: PLAIN }),
      ],
    };

    const repositoryRun = await setup.runner.run({
      ...MJS_RUN,
      repoRoot: repository,
      files: [plainFile.value],
      trackedPaths: [packageFile.value, plainFile.value],
      bindings: createBindings(edition.value),
    });

    expect({ written, repositoryRun }).toEqual({
      written: { scratch: [DONE, DONE], config: FIVE_WRITTEN, files: [WRITTEN, WRITTEN] },
      repositoryRun: {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: [],
          measured: [createMeasured({ file: plainFile.value })],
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
      },
    });
  });
});
