import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { createClauseAddress } from "../../src/domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { SourceCase } from "../../src/domain/rule-set/rule-set-types.ts";
import type { RunnerClause } from "../../src/domain/runner/runner-module-types.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import {
  createEslintRunner,
  ESLINT_PROJECTED_KINDS,
} from "../../src/infrastructure/engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import { createEslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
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

const createRunnerConformance = (request: {
  readonly modules: EslintToolchainModules;
  readonly projectionFile: RepoPath;
  readonly clause: RunnerClause;
  readonly cases: readonly SourceCase[];
}) =>
  checkConformance({
    clause: request.clause,
    cases: request.cases,
    runner: runnerModuleSchema.parse(
      toolchainBoundEmbeddedRunner({
        toolchain: loadEslintToolchain({
          peers: { location: DEVELOPMENT_PEERS.location, modules: request.modules },
        }),
        projectedKinds: ESLINT_PROJECTED_KINDS,
        runnerOf: (toolchain) =>
          createEslintRunner({
            projectionFile: request.projectionFile,
            fileText: createDefaultFileTextPort({}),
            fileRemoval: createDefaultFileRemovalPort({}),
            modules: createDefaultModuleLoaderPort({}),
            path: createDefaultPathPort({}),
            eslint: createEslintPort({
              toolchain,
              reusedRuleSources: createReusedRuleSourcesPort({
                location: DEVELOPMENT_PEERS.location,
                modules: request.modules,
              }),
            }),
            moduleExtension: ".ts",
          }),
      }),
    ),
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
      readonly address:
        | "CD-14#class-syntax"
        | "CD-14#static-only-class"
        | "CD-44#parameter-reassignment";
      readonly clause: Omit<RunnerClause, "edition" | "address">;
      readonly flagged: Omit<SourceCase, "fileName"> & {
        readonly fileName: "decl.ts" | "src/paths.ts" | "src/bump.ts";
      };
      readonly allowed: Omit<SourceCase, "fileName"> & {
        readonly fileName: "factory.ts" | "src/store.ts" | "src/fill.ts";
      };
    }>([
      {
        name: "the class-authoring rule from its shared plugin module",
        address: "CD-14#class-syntax",
        clause: {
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
        flagged: {
          name: "class declaration",
          fileName: "decl.ts",
          source: "export class Alpha {}\n",
          expectedLines: [1],
        },
        allowed: {
          name: "factory function",
          fileName: "factory.ts",
          source: "export const createAlpha = () => ({});\n",
          expectedLines: [],
        },
      },
      {
        name: "a typescript-eslint rule the piece reuses",
        address: "CD-14#static-only-class",
        clause: {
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
        flagged: {
          name: "class with only static members",
          fileName: "src/paths.ts",
          source: 'export class Paths {\n  static root = "/";\n}\n',
          expectedLines: [1],
        },
        allowed: {
          name: "class with an instance member",
          fileName: "src/store.ts",
          source: "export class Store {\n  value = 1;\n}\n",
          expectedLines: [],
        },
      },
      {
        name: "an ESLint core rule the piece reuses",
        address: "CD-44#parameter-reassignment",
        clause: {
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
        flagged: {
          name: "assigning to a parameter",
          fileName: "src/bump.ts",
          source:
            "export const bump = (count: number): number => {\n  count = count + 1;\n  return count;\n};\n",
          expectedLines: [2],
        },
        allowed: {
          name: "assigning to a parameter's field",
          fileName: "src/fill.ts",
          source:
            "export const fill = (target: { value: number }): void => {\n  target.value = 1;\n};\n",
          expectedLines: [],
        },
      },
    ])(
      "$name has no conformance failure over its flag and allow cases",
      async ({ address, clause, flagged, allowed }) => {
        const edition = createEdition("1");
        assert(edition.outcome === "ok");
        const clauseAddress = createClauseAddress(address);
        assert(clauseAddress.outcome === "ok");
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const files = everyOk({
          entries: [flagged.fileName, allowed.fileName],
          resolve: createRepoPath,
        });
        assert(files.outcome === "ok");
        const [flaggedFile, allowedFile] = files.value;

        const conformance = await createRunnerConformance({
          modules,
          projectionFile: projectionFiles.value.versionOne,
          clause: { ...clause, address: clauseAddress.value, edition: edition.value },
          cases: [
            { ...flagged, fileName: flaggedFile },
            { ...allowed, fileName: allowedFile },
          ],
        });

        expect(conformance).toEqual({ outcome: "ok", value: [] });
      },
    );

    it.each<{
      readonly name: string;
      readonly edition: "1" | "2";
      readonly expectedLines: readonly number[];
    }>([
      {
        name: "a shared plugin rule module at its first edition",
        edition: "1",
        expectedLines: [2],
      },
      {
        name: "a shared plugin rule module at its second edition",
        edition: "2",
        expectedLines: [1, 2],
      },
    ])(
      "$name has no conformance failure over its ordinary and conditional skips",
      async ({ edition, expectedLines }) => {
        const createdEdition = createEdition(edition);
        assert(createdEdition.outcome === "ok");
        const clauseAddress = createClauseAddress("CD-27#skipped-tests");
        assert(clauseAddress.outcome === "ok");
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const conditionalFile = createRepoPath("conditional.test.ts");
        assert(conditionalFile.outcome === "ok");

        const conformance = await createRunnerConformance({
          modules,
          projectionFile: projectionFiles.value.versionOne,
          clause: {
            address: clauseAddress.value,
            anchor: { kind: "keyword", keyword: "skip" },
            pieceRoot: `${INSTALL_ROOT}/src/infrastructure/engines/protocol/plugin-rules`,
            settings: {
              pluginNamespace: "hone-cd27",
              pluginModule: "test-modifiers.ts",
              rule: "skipped-tests",
              authoredCheck: "test-switched-off#skipped-tests",
            },
            clauseSettings: {},
            edition: createdEdition.value,
          },
          cases: [
            {
              name: "ordinary and conditional skips",
              fileName: conditionalFile.value,
              source:
                'it.skipIf(onWindows)("conditional", () => {});\nit.skip("ordinary", () => {});',
              expectedLines,
            },
          ],
        });

        expect(conformance).toEqual({ outcome: "ok", value: [] });
      },
    );
  },
);
