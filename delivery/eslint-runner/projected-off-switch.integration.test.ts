import { describe, expect, it, onTestFinished } from "vitest";

import type { ExceptionRecord } from "../../src/domain/records/discipline-exceptions/exception-record.ts";
import { repoPathOf } from "../../src/domain/repository/repo-path-of.ts";
import type { Result } from "../../src/domain/result.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../src/domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../src/domain/rule-set/discipline-id-of.ts";
import { editionOf } from "../../src/domain/rule-set/edition-of.ts";
import type { RunnerFailure } from "../../src/domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../src/domain/runner/runner-module-types.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import {
  createEslintRunner,
  ESLINT_PROJECTED_KINDS,
} from "../../src/infrastructure/engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import {
  eslint9PieceModules,
  eslint9ToolchainModules,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import type { ReturnedEmbeddedRunReport } from "../../src/infrastructure/engines/protocol/embedded/embedded-run-report-schema.ts";
import { toolchainBoundEmbeddedRunner } from "../../src/infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
});

describe.each([
  {
    line: "eslint-10",
    modules: DEVELOPMENT_PEERS.modules,
    pieceModules: createDefaultModuleLoaderPort({}),
  },
  {
    line: "eslint-9",
    modules: eslint9ToolchainModules,
    pieceModules: eslint9PieceModules({ base: createDefaultModuleLoaderPort({}) }),
  },
])(
  "real $line config resolution of the projection's own off-switch, over a consumer repository",
  ({ line, modules, pieceModules }) => {
    it.each<{
      readonly name: string;
      readonly folder: string;
      readonly consumerConfig: string;
      readonly projection: string;
      readonly clause: RunnerClause;
      readonly records: readonly ExceptionRecord[];
      readonly expected: Result<ReturnedEmbeddedRunReport, RunnerFailure>;
    }>([
      {
        name: "reports no config-override on the file a record projects off",
        folder: "held",
        consumerConfig:
          'import projection from "./disciplines.eslint.mjs";\n\nexport default [\n  { files: ["**/*.{ts,tsx,mts,cts}"] },\n  ...projection,\n];\n',
        projection:
          'import piece0 from "../../src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error" },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "route/\\\\[id\\\\].ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n',
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("class-syntax"),
          },
          anchor: { kind: "keyword", keyword: "class" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword`,
          clauseSettings: {},
          edition: editionOf("1"),
          settings: {
            pluginNamespace: "hone",
            pluginModule: "eslint-plugin.ts",
            rule: "no-class-authoring",
          },
        },
        records: [
          {
            kind: "authorised-location",
            clause: {
              ruleSet: TOOL_RULE_SET,
              discipline: disciplineIdOf("CD-14"),
              clause: clauseIdOf("class-syntax"),
            },
            mechanism: "eslint",
            file: repoPathOf("route/[id].ts"),
            reason: "wrapping factory for a library construction",
          },
        ],
        expected: {
          outcome: "ok",
          value: {
            hits: [
              {
                anchor: { line: 1, column: 7 },
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/[id].ts"),
                snippet: "export class Kept {}",
              },
              {
                anchor: { line: 1, column: 7 },
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/i.ts"),
                snippet: "export class Kept {}",
              },
            ],
            measured: [
              {
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/[id].ts"),
              },
              {
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/i.ts"),
              },
            ],
            nativeExceptions: [],
            projection: "current",
            slices: [],
            unprojectedFolders: [],
          },
        },
      },
      {
        name: "reports the same off-switch as a config-override once no record holds the file",
        folder: "unheld",
        consumerConfig:
          'import projection from "./disciplines.eslint.mjs";\n\nexport default [\n  { files: ["**/*.{ts,tsx,mts,cts}"] },\n  ...projection,\n];\n',
        projection:
          'import piece0 from "../../src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error" },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "route/\\\\[id\\\\].ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n',
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("class-syntax"),
          },
          anchor: { kind: "keyword", keyword: "class" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword`,
          clauseSettings: {},
          edition: editionOf("1"),
          settings: {
            pluginNamespace: "hone",
            pluginModule: "eslint-plugin.ts",
            rule: "no-class-authoring",
          },
        },
        records: [],
        expected: {
          outcome: "ok",
          value: {
            hits: [
              {
                anchor: { line: 1, column: 7 },
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/[id].ts"),
                snippet: "export class Kept {}",
              },
              {
                anchor: { line: 1, column: 7 },
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/i.ts"),
                snippet: "export class Kept {}",
              },
            ],
            measured: [
              {
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/[id].ts"),
              },
              {
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/i.ts"),
              },
            ],
            nativeExceptions: [
              {
                kind: "config-override",
                clause: {
                  ruleSet: TOOL_RULE_SET,
                  discipline: disciplineIdOf("CD-14"),
                  clause: clauseIdOf("class-syntax"),
                },
                file: repoPathOf("route/[id].ts"),
              },
            ],
            projection: "out-of-date",
            slices: [],
            unprojectedFolders: [],
          },
        },
      },
    ])("$name", async ({ folder, consumerConfig, projection, clause, records, expected }) => {
      const repoRoot = absolutePathSchema.parse(
        `${INSTALL_ROOT}/artefacts/projected-off-switch-${line}-${folder}`,
      );
      onTestFinished(() => {
        createDefaultDirectoryTreePort({}).remove({ path: repoRoot });
      });
      const fileText = createDefaultFileTextPort({});
      const arranged = [
        createDefaultDirectoryPort({}).create({
          path: absolutePathSchema.parse(`${repoRoot}/route`),
        }),
        fileText.write({ path: `${repoRoot}/route/[id].ts`, text: "export class Kept {}\n" }),
        fileText.write({ path: `${repoRoot}/route/i.ts`, text: "export class Kept {}\n" }),
        fileText.write({ path: `${repoRoot}/eslint.config.mjs`, text: consumerConfig }),
        fileText.write({ path: `${repoRoot}/disciplines.eslint.mjs`, text: projection }),
      ];
      const runner = toolchainBoundEmbeddedRunner({
        toolchain: loadEslintToolchain({
          peers: { location: DEVELOPMENT_PEERS.location, modules },
        }),
        projectedKinds: ESLINT_PROJECTED_KINDS,
        runnerOf: (toolchain) =>
          createEslintRunner({
            fileText,
            fileRemoval: createDefaultFileRemovalPort({}),
            modules: pieceModules,
            path: createDefaultPathPort({}),
            eslint: createEslintPort({ toolchain }),
            moduleExtension: ".ts",
          }),
      });

      const run = await runner.run({
        repoRoot,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        files: [repoPathOf("route/[id].ts"), repoPathOf("route/i.ts")],
        trackedPaths: [repoPathOf("route/[id].ts"), repoPathOf("route/i.ts")],
        clauses: [clause],
        records,
      });

      expect({ arranged, run }).toEqual({
        arranged: [
          { outcome: "ok", value: undefined },
          { outcome: "ok", value: undefined },
          { outcome: "ok", value: undefined },
          { outcome: "ok", value: undefined },
          { outcome: "ok", value: undefined },
        ],
        run: expected,
      });
    });
  },
);
