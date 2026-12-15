import { assert, afterAll, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../src/domain/records/discipline-exceptions/exception-record.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../src/domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../src/domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { RunnerClause } from "../../src/domain/runner/runner-module-types.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import {
  createEslintRunner,
  ESLINT_PROJECTED_KINDS,
} from "../../src/infrastructure/engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import { createEslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { toolchainBoundEmbeddedRunner } from "../../src/infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";

const fileText = createDefaultFileTextPort({});

const fileRemoval = createDefaultFileRemovalPort({});

const modules = createDefaultModuleLoaderPort({});

const path = createDefaultPathPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort({});

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
});

const ESLINT_10_TOOLCHAIN = loadEslintToolchain({ peers: DEVELOPMENT_PEERS });

const ESLINT_9_TOOLCHAIN = loadEslintToolchain({
  peers: { location: DEVELOPMENT_PEERS.location, modules: eslint9ToolchainModules },
});

const LINES = [
  {
    line: "eslint-10",
    toolchain: ESLINT_10_TOOLCHAIN,
    reusedRuleSources: createReusedRuleSourcesPort(DEVELOPMENT_PEERS),
  },
  {
    line: "eslint-9",
    toolchain: ESLINT_9_TOOLCHAIN,
    reusedRuleSources: createReusedRuleSourcesPort({
      location: DEVELOPMENT_PEERS.location,
      modules: eslint9ToolchainModules,
    }),
  },
];

const createEmbeddedRunner = (request: {
  readonly line: (typeof LINES)[number];
  readonly projectionFile: RepoPath;
}) =>
  toolchainBoundEmbeddedRunner({
    toolchain: request.line.toolchain,
    projectedKinds: ESLINT_PROJECTED_KINDS,
    runnerOf: (toolchain) =>
      createEslintRunner({
        projectionFile: request.projectionFile,
        fileText,
        fileRemoval,
        modules,
        path,
        eslint: createEslintPort({
          toolchain,
          reusedRuleSources: request.line.reusedRuleSources,
        }),
        moduleExtension: ".ts",
      }),
  });

const SCRATCH = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "artefacts", "projected-off-switch"] }),
);

afterAll(() => {
  directoryTree.remove({ path: SCRATCH });
});

const DONE = { outcome: "ok", value: undefined };

const CLASS_SYNTAX = { ruleSet: TOOL_RULE_SET, discipline: "CD-14", clause: "class-syntax" };

const ESLINT_CLAUSE = {
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
  clauseSettings: {},
  settings: {
    pluginNamespace: "hone",
    pluginModule: "class-authoring.ts",
    rule: "no-class-authoring",
  },
} satisfies Omit<RunnerClause, "edition" | "address">;

const SETTINGS = `{
  "version": 1,
  "ruleSets": {},
  "clauses": {
    "CD-14#class-syntax": "eslint"
  }
}
`;

const ROUTE_PROJECTION = `import piece0 from "../../../src/infrastructure/engines/protocol/plugin-rules/class-authoring.ts";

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
      "route/\\\\[id\\\\].ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PROJECTED_CONFIG = `import projection from "./disciplines.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
];
`;

const KEPT_CLASS = "export class Kept {}\n";

const KEPT_CLASS_HITS = [
  {
    anchor: { column: 7, line: 1 },
    clause: CLASS_SYNTAX,
    file: "route/[id].ts",
    snippet: "export class Kept {}",
  },
  {
    anchor: { column: 7, line: 1 },
    clause: CLASS_SYNTAX,
    file: "route/i.ts",
    snippet: "export class Kept {}",
  },
];

const ROUTE_PATHS = ["route/[id].ts", "route/i.ts"] as const;

const createRouteLocation = (request: {
  readonly classSyntax: ClauseAddress;
  readonly file: RepoPath;
}): ExceptionRecord => ({
  kind: "authorised-location",
  clause: request.classSyntax,
  mechanism: "eslint",
  file: request.file,
  reason: "wrapping factory for a library construction",
});

describe.each(LINES)(
  "real $line config resolution of the projection's own off-switch, over a consumer repository",
  (line) => {
    it("reports no config-override on the file a record projects off", async () => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const paths = everyOk({ entries: ROUTE_PATHS, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const [routeFile] = paths.value;
      const eslintClause: RunnerClause = {
        ...ESLINT_CLAUSE,
        address: classSyntax.value,
        edition: firstEdition.value,
      };
      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-recorded`);
      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/route`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: ROUTE_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/route/[id].ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/route/i.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const run = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: paths.value,
        trackedPaths: paths.value,
        clauses: [eslintClause],
        records: [createRouteLocation({ classSyntax: classSyntax.value, file: routeFile })],
      });

      expect([madeFiles, run]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        {
          outcome: "ok",
          value: {
            hits: KEPT_CLASS_HITS,
            measured: [
              { clause: CLASS_SYNTAX, file: "route/[id].ts" },
              { clause: CLASS_SYNTAX, file: "route/i.ts" },
            ],
            nativeExceptions: [],
            projection: "current",
            slices: [],
            unprojectedFolders: [],
          },
        },
      ]);
    });

    it("reports the same off-switch as a config-override once no record holds the file", async () => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const classSyntax = createClauseAddress("CD-14#class-syntax");
      assert(classSyntax.outcome === "ok");
      const paths = everyOk({ entries: ROUTE_PATHS, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const eslintClause: RunnerClause = {
        ...ESLINT_CLAUSE,
        address: classSyntax.value,
        edition: firstEdition.value,
      };
      const repo = absolutePathSchema.parse(`${SCRATCH}/${line.line}-unrecorded`);
      const madeFiles = [
        directoryTree.remove({ path: repo }),
        directory.create({ path: absolutePathSchema.parse(`${repo}/route`) }),
        fileText.write({ path: `${repo}/eslint.config.mjs`, text: PROJECTED_CONFIG }),
        fileText.write({ path: `${repo}/disciplines.eslint.mjs`, text: ROUTE_PROJECTION }),
        fileText.write({ path: `${repo}/disciplines.json`, text: SETTINGS }),
        fileText.write({ path: `${repo}/route/[id].ts`, text: KEPT_CLASS }),
        fileText.write({ path: `${repo}/route/i.ts`, text: KEPT_CLASS }),
      ];
      const projectionFiles = createEslintProjectionFiles();
      assert(projectionFiles.outcome === "ok");
      const embeddedRunner = createEmbeddedRunner({
        line,
        projectionFile: projectionFiles.value.versionOne,
      });

      const run = await embeddedRunner.run({
        repoRoot: repo,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: paths.value,
        trackedPaths: paths.value,
        clauses: [eslintClause],
        records: [],
      });

      expect([madeFiles, run]).toEqual([
        [DONE, DONE, DONE, DONE, DONE, DONE, DONE],
        {
          outcome: "ok",
          value: {
            hits: KEPT_CLASS_HITS,
            measured: [
              { clause: CLASS_SYNTAX, file: "route/[id].ts" },
              { clause: CLASS_SYNTAX, file: "route/i.ts" },
            ],
            nativeExceptions: [
              { kind: "config-override", clause: CLASS_SYNTAX, file: "route/[id].ts" },
            ],
            projection: "out-of-date",
            slices: [],
            unprojectedFolders: [],
          },
        },
      ]);
    });
  },
);
