import { assert, describe, expect, it, vi } from "vitest";

import { runCheckConformance } from "../../src/application/conformance/check-conformance.ts";
import type { NamedConformancePort } from "../../src/application/ports/engine/engine-port.ts";
import type { NamedCheckExamplesRepository } from "../../src/application/ports/rule-set/named-check-examples.ts";
import type { CheckAddressText } from "../../src/domain/language-layer/check-address-text.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import { createEdition } from "../../src/domain/rule-set/create-edition.ts";
import type { SourceCase } from "../../src/domain/rule-set/rule-set-types.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createNamedCheckExamplesRepository } from "../../src/infrastructure/content-files/rule-sets/named-check-examples.ts";
import { readVocabularyTerms } from "../../src/infrastructure/content-files/vocabulary/read-vocabulary-terms.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
} from "../../src/infrastructure/engines/eslint/runner/checks-runner/checks-runner.ts";
import { ESLINT_PROJECTED_KINDS } from "../../src/infrastructure/engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import type { EslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { createEslintProjectionFiles } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
  loadEslintToolchain,
} from "../../src/infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../src/infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { namedChecksRunnerModuleSchema } from "../../src/infrastructure/engines/protocol/checks/checks-runner-module-schema.ts";
import { namedCheckConformance } from "../../src/infrastructure/engines/protocol/conformance.ts";
import { toolchainBoundNamedChecksRunner } from "../../src/infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createDefaultFileRemovalPort } from "../../src/infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../src/infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { loadFailureDetail } from "../../src/infrastructure/printed-report/load-failures/load-failure-text.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: INSTALL_ROOT,
  installForm: "source",
});

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const createShippedRunner = (request: {
  readonly modules: EslintToolchainModules;
  readonly projectionFiles: EslintProjectionFiles;
}) =>
  namedChecksRunnerModuleSchema.parse(
    toolchainBoundNamedChecksRunner({
      fileScope: "typescript",
      toolchain: loadEslintToolchain({
        peers: { location: DEVELOPMENT_PEERS.location, modules: request.modules },
      }),
      projectedKinds: ESLINT_PROJECTED_KINDS,
      runnerOf: (toolchain) => {
        const platform = {
          fileText,
          fileRemoval: createDefaultFileRemovalPort({}),
          modules: createDefaultModuleLoaderPort({}),
          path,
          eslint: createEslintPort({
            toolchain,
            reusedRuleSources: createReusedRuleSourcesPort({
              location: DEVELOPMENT_PEERS.location,
              modules: request.modules,
            }),
          }),
          moduleExtension: ".ts",
        } as const;
        return createRequestChecksRunner({
          platform,
          ports: createChecksRunnerPorts(platform),
          projectionFiles: request.projectionFiles,
        });
      },
    }),
  );

const runShippedConformance = (request: {
  readonly modules: EslintToolchainModules;
  readonly projectionFiles: EslintProjectionFiles;
  readonly check: CheckAddressText;
  readonly examples: NamedCheckExamplesRepository;
}) =>
  runCheckConformance({
    ruleSet: TOOL_RULE_SET,
    check: request.check,
    engine: "eslint",
    installRoot: INSTALL_ROOT,
    moduleExtension: ".ts",
    path,
    modules: createDefaultModuleLoaderPort({}),
    examples: request.examples,
    terms: (termsRequest) =>
      readVocabularyTerms({
        fileText,
        directory: createDefaultDirectoryPort({}),
        path,
        ...termsRequest,
      }),
    loadFailureDetail,
    enginePort: {
      load: vi
        .fn<NamedConformancePort["load"]>()
        .mockResolvedValue({ outcome: "ok", value: createShippedRunner(request) }),
      conform: namedCheckConformance,
    },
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
  "the ESLint checks runner on $line, built as the shipped one is, conforms over each kind of piece it loads",
  ({ modules }) => {
    it.each<{
      readonly name: string;
      readonly check: CheckAddressText;
      readonly flagged: Omit<SourceCase, "fileName"> & {
        readonly fileName: "decl.ts" | "src/paths.ts" | "src/bump.ts";
      };
      readonly allowed: Omit<SourceCase, "fileName"> & {
        readonly fileName: "factory.ts" | "src/store.ts" | "src/fill.ts";
      };
    }>([
      {
        name: "the class-authoring rule from its shared plugin module",
        check: "authored-class-or-this#class-keyword",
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
        check: "authored-class-or-this#static-members-only",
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
        check: "rebinding#parameter-reassignment",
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
      async ({ check, flagged, allowed }) => {
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const piece = createNamedCheckExamplesRepository({ fileText, path }).read({
          installRoot: INSTALL_ROOT,
          ruleSetRoot: INSTALL_ROOT,
          check,
          engine: "eslint",
        });
        assert(piece.outcome === "ok");
        const files = everyOk({
          entries: [flagged.fileName, allowed.fileName],
          resolve: createRepoPath,
        });
        assert(files.outcome === "ok");
        const [flaggedFile, allowedFile] = files.value;
        const examples = {
          read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              piece: piece.value.piece,
              examples: [
                { ...flagged, fileName: flaggedFile },
                { ...allowed, fileName: allowedFile },
              ],
            },
          }),
        };

        const conformance = await runShippedConformance({
          modules,
          projectionFiles: projectionFiles.value,
          check,
          examples,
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
        const projectionFiles = createEslintProjectionFiles();
        assert(projectionFiles.outcome === "ok");
        const createdEdition = createEdition(edition);
        assert(createdEdition.outcome === "ok");
        const conditionalFile = createRepoPath("conditional.test.ts");
        assert(conditionalFile.outcome === "ok");
        const piece = createNamedCheckExamplesRepository({ fileText, path }).read({
          installRoot: INSTALL_ROOT,
          ruleSetRoot: INSTALL_ROOT,
          check: "test-switched-off#skipped-tests",
          engine: "eslint",
        });
        assert(piece.outcome === "ok");
        const examples = {
          read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              piece: piece.value.piece,
              examples: [
                {
                  name: "ordinary and conditional skips",
                  fileName: conditionalFile.value,
                  source:
                    'it.skipIf(onWindows)("conditional", () => {});\nit.skip("ordinary", () => {});',
                  expectedLines,
                  edition: createdEdition.value,
                },
              ],
            },
          }),
        };

        const conformance = await runShippedConformance({
          modules,
          projectionFiles: projectionFiles.value,
          check: "test-switched-off#skipped-tests",
          examples,
        });

        expect(conformance).toEqual({ outcome: "ok", value: [] });
      },
    );
  },
);
