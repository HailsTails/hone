import { assert, describe, expect, it, vi } from "vitest";

import { runCheckConformance } from "../application/conformance/check-conformance.ts";
import type { NamedConformancePort } from "../application/ports/engine/engine-port.ts";
import type { CheckAddressText } from "../domain/language-layer/check-address-text.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createNamedCheckExamplesRepository } from "../infrastructure/content-files/rule-sets/named-check-examples.ts";
import { readVocabularyTerms } from "../infrastructure/content-files/vocabulary/read-vocabulary-terms.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
} from "../infrastructure/engines/eslint/runner/checks-runner/checks-runner.ts";
import { ESLINT_PROJECTED_KINDS } from "../infrastructure/engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import { createEslintProjectionFiles } from "../infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "../infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { createEslintPort } from "../infrastructure/engines/eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { namedChecksRunnerModuleSchema } from "../infrastructure/engines/protocol/checks/checks-runner-module-schema.ts";
import { namedCheckConformance } from "../infrastructure/engines/protocol/conformance.ts";
import { createRunnerLoader } from "../infrastructure/engines/protocol/engine-run/engine-run.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { toolchainBoundNamedChecksRunner } from "../infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createDefaultFileRemovalPort } from "../infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { loadFailureDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const FILE_PORTS = {
  fileText: createDefaultFileTextPort({}),
  directory: createDefaultDirectoryPort({}),
} as const;

const ESLINT_CHECKS: readonly CheckAddressText[] = [
  "authored-class-or-this#class-keyword",
  "authored-class-or-this#static-members-only",
  "claimed-type#non-null-assertions",
  "long-function#function-length",
  "name-off-its-casing#filename-case",
  "name-off-its-casing#naming-convention",
  "name-off-the-vocabulary#name-ending",
  "positional-parameters#parameter-count",
  "rebinding#parameter-reassignment",
  "tangled-function#cognitive-complexity",
  "test-switched-off#focused-tests",
  "test-switched-off#skipped-tests",
  "thrown-non-error#throw-only-error",
  "untyped-value#explicit-any",
  "untyped-value#implicit-any-let",
  "wide-input#unread-parameter",
  "work-inside-a-condition#else-after-an-exit",
];

describe.each(["eslint", "oxlint"] as const)(
  "the %s runner conforms to every ESLint check’s flag and allow cases",
  (engine) => {
    it.each(ESLINT_CHECKS)(
      "%s has no conformance failure over its flag and allow cases",
      async (check) => {
        const path = createDefaultPathPort({});

        const conformance = await runCheckConformance({
          ruleSet: TOOL_RULE_SET,
          check,
          engine,
          installRoot: INSTALL_ROOT,
          moduleExtension: ".ts",
          path,
          modules: createDefaultModuleLoaderPort({}),
          examples: createNamedCheckExamplesRepository({ fileText: FILE_PORTS.fileText, path }),
          terms: (request) => readVocabularyTerms({ ...FILE_PORTS, path, ...request }),
          loadFailureDetail,
          enginePort: {
            load: createRunnerLoader({ runnerModuleOf: runnerModuleAt }),
            conform: namedCheckConformance,
          },
        });

        expect(conformance).toEqual({ outcome: "ok", value: [] });
      },
    );
  },
);

describe("the ESLint checks runner on eslint-9, built as the shipped one is", () => {
  it.each(ESLINT_CHECKS)(
    "%s has no conformance failure over its flag and allow cases",
    async (check) => {
      const path = createDefaultPathPort({});
      const { location } = defaultEslintToolchainPeers({
        installRoot: INSTALL_ROOT,
        installForm: "source",
      });
      const lineRunner = namedChecksRunnerModuleSchema.parse(
        toolchainBoundNamedChecksRunner({
          fileScope: "typescript",
          toolchain: loadEslintToolchain({
            peers: { location, modules: eslint9ToolchainModules },
          }),
          projectedKinds: ESLINT_PROJECTED_KINDS,
          runnerOf: (toolchain) => {
            const projectionFiles = createEslintProjectionFiles();
            assert(projectionFiles.outcome === "ok");
            const platform = {
              fileText: FILE_PORTS.fileText,
              fileRemoval: createDefaultFileRemovalPort({}),
              modules: createDefaultModuleLoaderPort({}),
              path,
              eslint: createEslintPort({
                toolchain,
                reusedRuleSources: createReusedRuleSourcesPort({
                  location,
                  modules: eslint9ToolchainModules,
                }),
              }),
              moduleExtension: ".ts",
            } as const;
            return createRequestChecksRunner({
              platform,
              ports: createChecksRunnerPorts(platform),
              projectionFiles: projectionFiles.value,
            });
          },
        }),
      );

      const conformance = await runCheckConformance({
        ruleSet: TOOL_RULE_SET,
        check,
        engine: "eslint",
        installRoot: INSTALL_ROOT,
        moduleExtension: ".ts",
        path,
        modules: createDefaultModuleLoaderPort({}),
        examples: createNamedCheckExamplesRepository({ fileText: FILE_PORTS.fileText, path }),
        terms: (request) => readVocabularyTerms({ ...FILE_PORTS, path, ...request }),
        loadFailureDetail,
        enginePort: {
          load: vi
            .fn<NamedConformancePort["load"]>()
            .mockResolvedValue({ outcome: "ok", value: lineRunner }),
          conform: namedCheckConformance,
        },
      });

      expect(conformance).toEqual({ outcome: "ok", value: [] });
    },
  );
});
