import { describe, expect, it, onTestFinished } from "vitest";

import type { ExceptionRecord } from "../../src/domain/records/discipline-exceptions/exception-record.ts";
import { repoPathOf } from "../../src/domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../src/domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../src/domain/rule-set/discipline-id-of.ts";
import { editionOf } from "../../src/domain/rule-set/edition-of.ts";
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

const CONSUMER_CONFIG_TEXT =
  'import projection from "./disciplines.eslint.mjs";\n\nexport default [\n  { files: ["**/*.{ts,tsx,mts,cts}"] },\n  ...projection,\n];\n';

const PROJECTION_TEXT =
  'import piece0 from "../../src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/hone",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "hone": piece0 },\n    rules: { "hone/no-class-authoring": "error" },\n  },\n  {\n    name: "hone-core/file-records/CD-14#class-syntax",\n    files: [\n      "route/\\\\[id\\\\].ts",\n    ],\n    rules: { "hone/no-class-authoring": "off" },\n  },\n];\n';

const CLASS_SYNTAX_CLAUSE: RunnerClause = {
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
};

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
      readonly records: readonly ExceptionRecord[];
      readonly expected: object;
    }>([
      {
        name: "reports no config-override on the file a record projects off",
        folder: "held",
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
        expected: { outcome: "ok", value: { nativeExceptions: [], projection: "current" } },
      },
      {
        name: "reports the same off-switch as a config-override once no record holds the file",
        folder: "unheld",
        records: [],
        expected: {
          outcome: "ok",
          value: {
            nativeExceptions: [
              {
                kind: "config-override",
                clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
                file: "route/[id].ts",
              },
            ],
          },
        },
      },
    ])("$name", async ({ folder, records, expected }) => {
      const repoRoot = absolutePathSchema.parse(
        `${INSTALL_ROOT}/artefacts/projected-off-switch-${line}-${folder}`,
      );
      onTestFinished(() => {
        expect(createDefaultDirectoryTreePort({}).remove({ path: repoRoot })).toEqual({
          outcome: "ok",
          value: undefined,
        });
      });
      const fileText = createDefaultFileTextPort({});
      const arranged = [
        createDefaultDirectoryPort({}).create({
          path: absolutePathSchema.parse(`${repoRoot}/route`),
        }),
        fileText.write({ path: `${repoRoot}/route/[id].ts`, text: "export class Kept {}\n" }),
        fileText.write({ path: `${repoRoot}/route/i.ts`, text: "export class Kept {}\n" }),
        fileText.write({
          path: `${repoRoot}/eslint.config.mjs`,
          text: CONSUMER_CONFIG_TEXT,
        }),
        fileText.write({
          path: `${repoRoot}/disciplines.eslint.mjs`,
          text: PROJECTION_TEXT,
        }),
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
        clauses: [CLASS_SYNTAX_CLAUSE],
        records,
      });

      expect(arranged).toEqual([
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
      ]);
      expect(run).toMatchObject(expected);
    });
  },
);
