import { afterAll, assert, describe, expect, it } from "vitest";

import type {
  EngineCheck,
  NamedEslintRunRequest,
} from "../../src/application/ports/engine/engine-run.ts";
import { applyProjectionEntries } from "../../src/application/projection/apply-projection-entries.ts";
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

const fileRemoval = createDefaultFileRemovalPort({});

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const SCRATCH = `${INSTALL_ROOT}/artefacts/native-inline-integration`;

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
} satisfies Partial<NamedEslintRunRequest>;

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

const CHECKS_FILE = `import hone from "../../../src/eslint-plugin.ts";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/authored-class-or-this#class-keyword": "error" } }];
`;

const PROJECTION = `import checks from "./hone.eslint.checks.mjs";
export default [...checks];
`;

const TEAM_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const KEPT_CLASS = "export class Kept {}\n";

const CHECK_ID = "authored-class-or-this#class-keyword";

const RULE_ID = `hone/${CHECK_ID}`;

const DISABLE_FILE = {
  file: "i/disable-file.ts",
  text: `/* eslint-disable */\n${KEPT_CLASS}`,
} as const;

const DISABLE_FILE_NAMED = {
  file: "i/disable-file-named.ts",
  text: `/* eslint-disable ${RULE_ID} */\n${KEPT_CLASS}`,
} as const;

const DISABLE_LINE = {
  file: "i/disable-line.ts",
  text: `export const plain = 1;\nexport class Kept {} // eslint-disable-line ${RULE_ID}\n`,
} as const;

const DISABLE_NEXT_LINE = {
  file: "i/disable-next-line.ts",
  text: `// eslint-disable-next-line ${RULE_ID}\n${KEPT_CLASS}`,
} as const;

const RULE_CONFIG = {
  file: "i/rule-config.ts",
  text: `/* eslint ${RULE_ID}: "off" */\n${KEPT_CLASS}`,
} as const;

const OTHER_RULE = {
  file: "i/other-rule.ts",
  text: `/* eslint-disable no-console */\n${KEPT_CLASS}`,
} as const;

const ENABLE = {
  file: "i/enable.ts",
  text: `/* eslint-enable ${RULE_ID} */\n${KEPT_CLASS}`,
} as const;

const GLOBAL = { file: "i/global.ts", text: `/* global foo */\n${KEPT_CLASS}` } as const;

const BASE_FILES_WRITTEN = [
  { outcome: "ok", value: null },
  { outcome: "ok", value: null },
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
];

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
])("the version 2 ESLint runner on real $line, over inline comments", (row) => {
  const reusedRuleSources = createReusedRuleSourcesPort({
    location: PEER_LOCATION,
    modules: row.toolchainModules,
  });

  const peers = { location: PEER_LOCATION, modules: row.toolchainModules };

  const createRunSetup = (request: {
    readonly edition: Edition;
    readonly toolchain: EslintToolchain;
    readonly projectionFiles: EslintProjectionFiles;
  }) => {
    const eslint = createEslintPort({ toolchain: request.toolchain, reusedRuleSources });
    const platform = { ...RUNNER_PORTS, eslint };
    return {
      declarationText: eslint.boundary.declarationText,
      bindings: createBindings(request.edition),
      runner: createRequestChecksRunner({
        platform,
        ports: createChecksRunnerPorts(platform),
        projectionFiles: request.projectionFiles,
      }),
    };
  };

  const writeRepo = (request: {
    readonly repo: string;
    readonly folder: string;
    readonly declarationText: string;
  }) => [
    scratch.removeTree({ path: request.repo }),
    scratch.makeDirectory({ path: `${request.repo}/${request.folder}` }),
    fileText.write({ path: `${request.repo}/eslint.config.mjs`, text: TEAM_CONFIG }),
    fileText.write({ path: `${request.repo}/hone.eslint.mjs`, text: PROJECTION }),
    fileText.write({ path: `${request.repo}/hone.eslint.checks.mjs`, text: CHECKS_FILE }),
    fileText.write({ path: `${request.repo}/hone.eslint.d.mts`, text: request.declarationText }),
    fileText.write({
      path: `${request.repo}/hone.eslint.checks.d.mts`,
      text: request.declarationText,
    }),
  ];

  const writeSource = (request: {
    readonly repo: string;
    readonly source: { readonly file: string; readonly text: string };
  }) =>
    fileText.write({ path: `${request.repo}/${request.source.file}`, text: request.source.text });

  const createRouteRequest = (request: {
    readonly repo: AbsolutePath;
    readonly bindings: NamedEslintRunRequest["bindings"];
    readonly config: RepoPath;
    readonly routeId: RepoPath;
    readonly routeI: RepoPath;
  }): NamedEslintRunRequest => ({
    ...MJS_RUN,
    repoRoot: request.repo,
    files: [request.routeId, request.routeI],
    trackedPaths: [request.config, request.routeId, request.routeI],
    bindings: request.bindings,
    answered: [
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "authored-class-or-this",
        check: "class-keyword",
        file: request.routeId,
      },
    ],
    declaredConfigLookup: "nearest-to-file",
  });

  it.each([
    {
      name: "reports a file-wide disable naming no check as a native exception reaching every selected check",
      folder: "file-wide",
      source: DISABLE_FILE,
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: "i/disable-file.ts",
          line: 1,
          text: "/* eslint-disable */",
          reach: "every-selected-check",
          extent: "to-end-of-file",
          check: CHECK_ID,
        },
      ],
    },
    {
      name: "reports a file-wide disable naming the check as a native exception reaching that check",
      folder: "file-wide-named",
      source: DISABLE_FILE_NAMED,
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: "i/disable-file-named.ts",
          line: 1,
          text: `/* eslint-disable ${RULE_ID} */`,
          reach: "one-check",
          extent: "to-end-of-file",
          check: CHECK_ID,
        },
      ],
    },
    {
      name: "reports a disable-line naming the check as a native exception on its line",
      folder: "line",
      source: DISABLE_LINE,
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: "i/disable-line.ts",
          line: 2,
          text: `// eslint-disable-line ${RULE_ID}`,
          reach: "one-check",
          extent: "lines",
          check: CHECK_ID,
        },
      ],
    },
    {
      name: "reports a disable-next-line naming the check as a native exception on the next line",
      folder: "next-line",
      source: DISABLE_NEXT_LINE,
      nativeExceptions: [
        {
          kind: "inline-disable",
          file: "i/disable-next-line.ts",
          line: 1,
          text: `// eslint-disable-next-line ${RULE_ID}`,
          reach: "one-check",
          extent: "lines",
          check: CHECK_ID,
        },
      ],
    },
    {
      name: "reports an inline rule configuration of the check as a native exception",
      folder: "rule-config",
      source: RULE_CONFIG,
      nativeExceptions: [
        {
          kind: "inline-rule-config",
          file: "i/rule-config.ts",
          line: 1,
          text: `/* eslint ${RULE_ID}: "off" */`,
          check: CHECK_ID,
        },
      ],
    },
    {
      name: "reports no native exception for a disable of another rule",
      folder: "other-rule",
      source: OTHER_RULE,
      nativeExceptions: [],
    },
    {
      name: "reports no native exception for an eslint-enable of the check",
      folder: "enable",
      source: ENABLE,
      nativeExceptions: [],
    },
    {
      name: "reports no native exception for a global comment",
      folder: "global",
      source: GLOBAL,
      nativeExceptions: [],
    },
  ])("$name", async ({ folder, source, nativeExceptions }) => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-inline-${folder}`);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { bindings, declarationText, runner } = createRunSetup({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles,
    });
    const baseWritten = writeRepo({ repo, folder: "i", declarationText });
    const sourceWritten = writeSource({ repo, source });
    const sourceFile = createRepoPath(source.file);
    assert(sourceFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [sourceFile.value],
      trackedPaths: [sourceFile.value],
      bindings,
      answered: [],
      declaredConfigLookup: undefined,
    });

    assert(outcome.outcome === "ok");
    expect(baseWritten).toEqual(BASE_FILES_WRITTEN);
    expect(sourceWritten).toEqual({ outcome: "ok", value: undefined });
    expect(outcome.value.nativeExceptions).toEqual(nativeExceptions);
  });

  it.each([
    {
      comment: "a file-wide disable naming no check",
      folder: "found-file-wide",
      source: DISABLE_FILE,
      snippet: "export class Kept {}",
    },
    {
      comment: "a file-wide disable naming the check",
      folder: "found-file-wide-named",
      source: DISABLE_FILE_NAMED,
      snippet: "export class Kept {}",
    },
    {
      comment: "a disable-line naming the check",
      folder: "found-line",
      source: DISABLE_LINE,
      snippet:
        "export class Kept {} // eslint-disable-line hone/authored-class-or-this#class-keyword",
    },
    {
      comment: "a disable-next-line naming the check",
      folder: "found-next-line",
      source: DISABLE_NEXT_LINE,
      snippet: "export class Kept {}",
    },
    {
      comment: "an inline rule configuration of the check",
      folder: "found-rule-config",
      source: RULE_CONFIG,
      snippet: "export class Kept {}",
    },
    {
      comment: "a disable of another rule",
      folder: "found-other-rule",
      source: OTHER_RULE,
      snippet: "export class Kept {}",
    },
    {
      comment: "an eslint-enable of the check",
      folder: "found-enable",
      source: ENABLE,
      snippet: "export class Kept {}",
    },
    {
      comment: "a global comment",
      folder: "found-global",
      source: GLOBAL,
      snippet: "export class Kept {}",
    },
  ])("still finds the class in a file with $comment", async ({ folder, source, snippet }) => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-inline-${folder}`);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { bindings, declarationText, runner } = createRunSetup({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles,
    });
    const baseWritten = writeRepo({ repo, folder: "i", declarationText });
    const sourceWritten = writeSource({ repo, source });
    const sourceFile = createRepoPath(source.file);
    assert(sourceFile.outcome === "ok");

    const outcome = await runner.run({
      ...MJS_RUN,
      repoRoot: repo,
      files: [sourceFile.value],
      trackedPaths: [sourceFile.value],
      bindings,
      answered: [],
      declaredConfigLookup: undefined,
    });

    assert(outcome.outcome === "ok");
    expect(baseWritten).toEqual(BASE_FILES_WRITTEN);
    expect(sourceWritten).toEqual({ outcome: "ok", value: undefined });
    expect(outcome.value.hits).toEqual([
      { anchor: { column: 7, line: 2 }, check: CHECK_ID, file: source.file, snippet },
    ]);
    expect(outcome.value.measured).toEqual([{ check: CHECK_ID, file: source.file }]);
  });

  it("matches route/[id].ts by its answered file in the generated projection", async () => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-route-brackets`);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { bindings, declarationText, runner } = createRunSetup({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles,
    });
    writeRepo({ repo, folder: "route", declarationText });
    writeSource({ repo, source: { file: "route/[id].ts", text: KEPT_CLASS } });
    writeSource({ repo, source: { file: "route/i.ts", text: KEPT_CLASS } });
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const routeId = createRepoPath("route/[id].ts");
    assert(routeId.outcome === "ok");
    const routeI = createRepoPath("route/i.ts");
    assert(routeI.outcome === "ok");
    const request = createRouteRequest({
      repo,
      bindings,
      config: config.value,
      routeId: routeId.value,
      routeI: routeI.value,
    });
    const projected = await runner.project(request);
    assert(projected.outcome === "ok", "the projection is generated");
    const files = projected.value;
    const applied = applyProjectionEntries({ fileText, fileRemoval, path, repoRoot: repo, files });

    const outcome = await runner.run(request);

    expect(applied).toEqual({
      outcome: "ok",
      value: [
        { path: "hone.eslint.mjs", effect: "written" },
        { path: "hone.eslint.checks.mjs", effect: "unchanged" },
        { path: "hone.eslint.d.mts", effect: "unchanged" },
        { path: "hone.eslint.checks.d.mts", effect: "unchanged" },
      ],
    });
    assert(outcome.outcome === "ok");
    expect(outcome.value.hits).toEqual([
      {
        anchor: { column: 7, line: 1 },
        check: CHECK_ID,
        file: "route/[id].ts",
        snippet: "export class Kept {}",
      },
      {
        anchor: { column: 7, line: 1 },
        check: CHECK_ID,
        file: "route/i.ts",
        snippet: "export class Kept {}",
      },
    ]);
    expect(outcome.value.measured).toEqual([
      { check: CHECK_ID, file: "route/[id].ts" },
      { check: CHECK_ID, file: "route/i.ts" },
    ]);
  });

  it("leaves the projection current with no native exception when route/[id].ts is matched by its answered file", async () => {
    const repo = absolutePathSchema.parse(`${SCRATCH}/${row.line}-route-brackets-current`);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok");
    const projectionFiles = createEslintProjectionFiles();
    const { bindings, declarationText, runner } = createRunSetup({
      edition: edition.value,
      toolchain: toolchain.value,
      projectionFiles,
    });
    writeRepo({ repo, folder: "route", declarationText });
    writeSource({ repo, source: { file: "route/[id].ts", text: KEPT_CLASS } });
    writeSource({ repo, source: { file: "route/i.ts", text: KEPT_CLASS } });
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const routeId = createRepoPath("route/[id].ts");
    assert(routeId.outcome === "ok");
    const routeI = createRepoPath("route/i.ts");
    assert(routeI.outcome === "ok");
    const request = createRouteRequest({
      repo,
      bindings,
      config: config.value,
      routeId: routeId.value,
      routeI: routeI.value,
    });
    const projected = await runner.project(request);
    assert(projected.outcome === "ok", "the projection is generated");
    const files = projected.value;
    const applied = applyProjectionEntries({ fileText, fileRemoval, path, repoRoot: repo, files });

    const outcome = await runner.run(request);

    expect(applied).toEqual({
      outcome: "ok",
      value: [
        { path: "hone.eslint.mjs", effect: "written" },
        { path: "hone.eslint.checks.mjs", effect: "unchanged" },
        { path: "hone.eslint.d.mts", effect: "unchanged" },
        { path: "hone.eslint.checks.d.mts", effect: "unchanged" },
      ],
    });
    assert(outcome.outcome === "ok");
    expect(outcome.value.nativeExceptions).toEqual([]);
    expect(outcome.value.projection).toBe("current");
  });
});
