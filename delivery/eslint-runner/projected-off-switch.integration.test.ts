import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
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
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/eslint-port/surface-port.ts";
import {
  createEslintProjectionFiles,
  type EslintProjectionFiles,
} from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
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
import { mapCheckRuleToVersionOneRuleId } from "../../src/infrastructure/upgrade/eslint-projection/version-one-plugins.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const fileText = createDefaultFileTextPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/projected-off-switch-integration`;

const PEER_LOCATION = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
}).location;

const DONE = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const CLASS_CHECK = "authored-class-or-this#class-keyword";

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

const RUN = {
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

const CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "${`hone/${CLASS_CHECK}`}": "error" } }];
`;

const ROUTE_PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/${CLASS_CHECK}",
  files: [
    "route/\\\\[id\\\\].ts",
  ],
  rules: {
    "hone/${CLASS_CHECK}": "off",
  },
}];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const KEPT_CLASS = "export class Kept {}\n";

const KEPT_CLASS_HITS = [
  {
    file: "route/[id].ts",
    anchor: { line: 1, column: 7 },
    snippet: "export class Kept {}",
    check: "authored-class-or-this#class-keyword",
  },
  {
    file: "route/i.ts",
    anchor: { line: 1, column: 7 },
    snippet: "export class Kept {}",
    check: "authored-class-or-this#class-keyword",
  },
];

const KEPT_CLASS_MEASURED = [
  { file: "route/[id].ts", check: "authored-class-or-this#class-keyword" },
  { file: "route/i.ts", check: "authored-class-or-this#class-keyword" },
];

const createRouteRepository = (request: {
  readonly repo: string;
  readonly declarationText: string;
}) => [
  scratch.removeTree({ path: request.repo }),
  scratch.makeDirectory({ path: `${request.repo}/route` }),
  fileText.write({ path: `${request.repo}/eslint.config.mjs`, text: TEAM_CONFIG }),
  fileText.write({ path: `${request.repo}/hone.eslint.mjs`, text: ROUTE_PROJECTION }),
  fileText.write({ path: `${request.repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
  fileText.write({ path: `${request.repo}/hone.eslint.d.mts`, text: request.declarationText }),
  fileText.write({
    path: `${request.repo}/hone.eslint.checks.d.mts`,
    text: request.declarationText,
  }),
  fileText.write({ path: `${request.repo}/route/[id].ts`, text: KEPT_CLASS }),
  fileText.write({ path: `${request.repo}/route/i.ts`, text: KEPT_CLASS }),
];

const WRITTEN_ROUTE_REPOSITORY = [
  DONE,
  DONE,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
  WRITTEN,
];

const createClassBindings = (edition: Edition): NamedEslintRunRequest["bindings"] => [
  {
    address: CLASS_CHECK,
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

const createRouteRunner = (request: {
  readonly eslint: EslintPlatformPorts["eslint"];
  readonly projectionFiles: EslintProjectionFiles;
}) => {
  const platform: EslintPlatformPorts = {
    fileText,
    fileRemoval: createDefaultFileRemovalPort({}),
    modules: createDefaultModuleLoaderPort({}),
    path,
    moduleExtension: ".ts",
    readReplacedRuleId: mapCheckRuleToVersionOneRuleId,
    eslint: request.eslint,
  };
  return createRequestChecksRunner({
    platform,
    ports: createChecksRunnerPorts(platform),
    projectionFiles: request.projectionFiles,
  });
};

const NO_FINDINGS = {
  nativeExceptions: [],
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
  { line: "eslint-10", toolchainModules: defaultEslintToolchainModules },
  { line: "eslint-9", toolchainModules: eslint9ToolchainModules },
])("real $line config resolution of the projection's own off block over a route file", (row) => {
  const reusedRuleSources = createReusedRuleSourcesPort({
    location: PEER_LOCATION,
    modules: row.toolchainModules,
  });

  it("reports no config-override on the bracketed file an answered record projects off", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-answered`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const madeFiles = createRouteRepository({
      repo,
      declarationText: eslint.boundary.declarationText,
    });
    const projectionFiles = createEslintProjectionFiles();
    const routeRunner = createRouteRunner({ eslint, projectionFiles });
    const bindings = createClassBindings(firstEdition.value);
    const routeFile = createRepoPath("route/[id].ts");
    assert(routeFile.outcome === "ok");
    const literalFile = createRepoPath("route/i.ts");
    assert(literalFile.outcome === "ok");
    const files = [routeFile.value, literalFile.value];
    const classAnswer = {
      ruleSet: TOOL_RULE_SET,
      symptom: "authored-class-or-this",
      check: "class-keyword",
      file: routeFile.value,
    } as const;

    const outcome = await routeRunner.run({
      ...RUN,
      repoRoot: repo,
      files,
      trackedPaths: files,
      bindings,
      answered: [classAnswer],
    });

    expect([madeFiles, outcome]).toEqual([
      WRITTEN_ROUTE_REPOSITORY,
      {
        outcome: "ok",
        value: { ...NO_FINDINGS, hits: KEPT_CLASS_HITS, measured: KEPT_CLASS_MEASURED },
      },
    ]);
  });

  it("reports the same off block as a config-override once no record holds the file", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-unanswered`);
    const toolchain = await loadEslintToolchain({
      peers: { location: PEER_LOCATION, modules: row.toolchainModules },
    });
    assert(toolchain.outcome === "ok", `the ${row.line} toolchain loads`);
    const eslint = createEslintPort({ toolchain: toolchain.value, reusedRuleSources });
    const madeFiles = createRouteRepository({
      repo,
      declarationText: eslint.boundary.declarationText,
    });
    const projectionFiles = createEslintProjectionFiles();
    const routeRunner = createRouteRunner({ eslint, projectionFiles });
    const bindings = createClassBindings(firstEdition.value);
    const paths = everyOk({
      entries: ["route/[id].ts", "route/i.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");

    const outcome = await routeRunner.run({
      ...RUN,
      repoRoot: repo,
      files: paths.value,
      trackedPaths: paths.value,
      bindings,
      answered: [],
    });

    expect([madeFiles, outcome]).toEqual([
      WRITTEN_ROUTE_REPOSITORY,
      {
        outcome: "ok",
        value: {
          ...NO_FINDINGS,
          hits: KEPT_CLASS_HITS,
          measured: KEPT_CLASS_MEASURED,
          projection: "out-of-date",
          projectionFile: "hone.eslint.mjs",
          nativeExceptions: [
            { kind: "config-override", file: "route/[id].ts", check: CLASS_CHECK },
          ],
        },
      },
    ]);
  });
});
