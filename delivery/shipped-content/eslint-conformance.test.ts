import { assert, describe, expect, it } from "vitest";

import { repoPathOf } from "../../src/domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../src/domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../src/domain/rule-set/discipline-id-of.ts";
import type { SourceCase } from "../../src/domain/rule-set/rule-set-types.ts";
import type { RunnerClause } from "../../src/domain/runner/runner-module-types.ts";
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
import { checkConformance } from "../../src/infrastructure/engines/protocol/conformance.ts";
import { runnerModuleSchema } from "../../src/infrastructure/engines/protocol/runner-module/runner-module-schema.ts";
import { toolchainBoundEmbeddedRunner } from "../../src/infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";

const INSTALL_ROOT = `${import.meta.dirname}/../..`;

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
});

describe.each([
  {
    line: "eslint-10",
    modules: DEVELOPMENT_PEERS.modules,
  },
  {
    line: "eslint-9",
    modules: eslint9ToolchainModules,
  },
])(
  "the version 1 ESLint runner on $line conforms over each kind of piece it loads",
  ({ modules }) => {
    it.each<{
      readonly name: string;
      readonly clause: Omit<RunnerClause, "edition">;
      readonly edition: "1" | "2";
      readonly cases: readonly SourceCase[];
    }>([
      {
        name: "the class-authoring rule from its shared plugin module",
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("class-syntax"),
          },
          anchor: { kind: "keyword", keyword: "class" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
          settings: {
            pluginNamespace: "hone",
            pluginModule: "class-authoring.ts",
            rule: "no-class-authoring",
            authoredCheck: "authored-class-or-this#class-keyword",
          },
          clauseSettings: {},
        },
        edition: "1",
        cases: [
          {
            name: "class declaration",
            fileName: repoPathOf("decl.ts"),
            source: "export class Alpha {}\n",
            expectedLines: [1],
          },
          {
            name: "factory function",
            fileName: repoPathOf("factory.ts"),
            source: "export const createAlpha = () => ({});\n",
            expectedLines: [],
          },
        ],
      },
      {
        name: "a typescript-eslint rule the piece reuses",
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-14"),
            clause: clauseIdOf("static-only-class"),
          },
          anchor: { kind: "keyword", keyword: "class" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/eslint/authored-class-or-this/static-members-only`,
          settings: {
            pluginNamespace: "hone",
            reuses: "typescript-eslint",
            rule: "no-extraneous-class",
            authoredCheck: "authored-class-or-this#static-members-only",
          },
          clauseSettings: {},
        },
        edition: "1",
        cases: [
          {
            name: "class with only static members",
            fileName: repoPathOf("src/paths.ts"),
            source: 'export class Paths {\n  static root = "/";\n}\n',
            expectedLines: [1],
          },
          {
            name: "class with an instance member",
            fileName: repoPathOf("src/store.ts"),
            source: "export class Store {\n  value = 1;\n}\n",
            expectedLines: [],
          },
        ],
      },
      {
        name: "an ESLint core rule the piece reuses",
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-44"),
            clause: clauseIdOf("parameter-reassignment"),
          },
          anchor: { kind: "keyword", keyword: "=" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/eslint/rebinding/parameter-reassignment`,
          settings: {
            pluginNamespace: "hone-cd44",
            reuses: "eslint",
            rule: "no-param-reassign",
            authoredCheck: "rebinding#parameter-reassignment",
          },
          clauseSettings: {},
        },
        edition: "1",
        cases: [
          {
            name: "assigning to a parameter",
            fileName: repoPathOf("src/bump.ts"),
            source:
              "export const bump = (count: number): number => {\n  count = count + 1;\n  return count;\n};\n",
            expectedLines: [2],
          },
          {
            name: "assigning to a parameter's field",
            fileName: repoPathOf("src/fill.ts"),
            source:
              "export const fill = (target: { value: number }): void => {\n  target.value = 1;\n};\n",
            expectedLines: [],
          },
        ],
      },
      {
        name: "a shared plugin rule module at its first edition",
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-27"),
            clause: clauseIdOf("skipped-tests"),
          },
          anchor: { kind: "keyword", keyword: "skip" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
          settings: {
            pluginNamespace: "hone-cd27",
            pluginModule: "test-modifiers.ts",
            rule: "skipped-tests",
            authoredCheck: "test-switched-off#skipped-tests",
          },
          clauseSettings: {},
        },
        edition: "1",
        cases: [
          {
            name: "ordinary and conditional skips",
            fileName: repoPathOf("conditional.test.ts"),
            source:
              'it.skipIf(onWindows)("conditional", () => {});\nit.skip("ordinary", () => {});',
            expectedLines: [2],
          },
        ],
      },
      {
        name: "a shared plugin rule module at its second edition",
        clause: {
          address: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-27"),
            clause: clauseIdOf("skipped-tests"),
          },
          anchor: { kind: "keyword", keyword: "skip" },
          pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
          settings: {
            pluginNamespace: "hone-cd27",
            pluginModule: "test-modifiers.ts",
            rule: "skipped-tests",
            authoredCheck: "test-switched-off#skipped-tests",
          },
          clauseSettings: {},
        },
        edition: "2",
        cases: [
          {
            name: "ordinary and conditional skips",
            fileName: repoPathOf("conditional.test.ts"),
            source:
              'it.skipIf(onWindows)("conditional", () => {});\nit.skip("ordinary", () => {});',
            expectedLines: [1, 2],
          },
        ],
      },
    ])(
      "$name has no conformance failure over its flag and allow cases",
      async ({ clause, edition, cases }) => {
        const createdEdition = createEdition(edition);
        assert(createdEdition.outcome === "ok");
        const runner = runnerModuleSchema.parse(
          toolchainBoundEmbeddedRunner({
            toolchain: loadEslintToolchain({
              peers: { location: DEVELOPMENT_PEERS.location, modules },
            }),
            projectedKinds: ESLINT_PROJECTED_KINDS,
            runnerOf: (toolchain) => {
              const projectionFiles = createEslintProjectionFiles();
              assert(projectionFiles.outcome === "ok");
              return createEslintRunner({
                projectionFile: projectionFiles.value.versionOne,
                fileText: createDefaultFileTextPort({}),
                fileRemoval: createDefaultFileRemovalPort({}),
                modules: createDefaultModuleLoaderPort({}),
                path: createDefaultPathPort({}),
                eslint: createEslintPort({
                  toolchain,
                  reusedRuleSources: createReusedRuleSourcesPort({
                    location: DEVELOPMENT_PEERS.location,
                    modules,
                  }),
                }),
                moduleExtension: ".ts",
              });
            },
          }),
        );

        const conformance = await checkConformance({
          clause: { ...clause, edition: createdEdition.value },
          cases,
          runner,
        });

        expect(conformance).toEqual({ outcome: "ok", value: [] });
      },
    );
  },
);
