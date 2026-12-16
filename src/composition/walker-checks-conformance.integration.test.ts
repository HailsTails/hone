import { assert, describe, expect, it, vi } from "vitest";

import { runCheckConformance } from "../application/conformance/check-conformance.ts";
import type { NamedConformancePort } from "../application/ports/engine/engine-port.ts";
import type { CheckAddressText } from "../domain/language-layer/check-address-text.ts";
import { mapCatalogueToEngineChecks } from "../domain/language-layer/engine-checks.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createNamedCheckExamplesRepository } from "../infrastructure/content-files/rule-sets/named-check-examples.ts";
import { readBoundCatalogue } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { readVocabularyTerms } from "../infrastructure/content-files/vocabulary/read-vocabulary-terms.ts";
import { namedChecksRunnerModuleSchema } from "../infrastructure/engines/protocol/checks/checks-runner-module-schema.ts";
import { namedCheckConformance } from "../infrastructure/engines/protocol/conformance.ts";
import { toolchainBoundNamedChecksRunner } from "../infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createWalkerRunner } from "../infrastructure/engines/walker/runner/create-walker-runner.ts";
import { namedChecksRunner } from "../infrastructure/engines/walker/runner/runner.ts";
import {
  loadParsePort,
  typeScriptPeersNamed,
} from "../infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import {
  createDefaultDirectoryPort,
  createDefaultEntryKindPort,
} from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { loadFailureDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

const FLOOR_PEERS = typeScriptPeersNamed({
  installRoot: INSTALL_ROOT,
  installForm: "source",
  packageName: "typescript-floor",
});

const WALKER_CHECKS: readonly CheckAddressText[] = [
  "ambient-randomness#random-call",
  "answer-set-in-a-hook#hook-answer",
  "assertion-outside-a-test-body#assertion-site",
  "authored-class-or-this#class-keyword",
  "boolean-in-a-signature#boolean-annotation",
  "branch-in-a-test#test-body",
  "built-unit-called-in-place#call-of-a-call",
  "call-inside-an-assertion#test-body",
  "claimed-type#cast-to-any",
  "claimed-type#unlisted-cast-site",
  "code-or-prose-read-as-text-in-a-test#raw-read",
  "computed-value-in-a-test#test-body",
  "date-used-directly#clock-sources",
  "default-on-a-closed-union#default-arm",
  "double-with-a-body#logic-in-a-passed-function",
  "double-with-a-body#stub-implementation",
  "drawer-path#drawer-names",
  "export-from-a-test#test-file-export",
  "failure-shaped-as-success#empty-catch",
  "fixture-outside-a-test#fixture-imports",
  "floating-version#version-selector",
  "inherited-environment-in-a-subprocess#git-spawn-environment",
  "inner-layer-imports-outer#layer-directions",
  "loop-keyword#loop-statement",
  "machine-touched-in-a-unit-test#machine-module-or-global",
  "many-spellings-of-one-concept#test-call-aliases",
  "module-or-global-patched#module-mock-call",
  "no-lock-file#committed-lock-file",
  "outside-import-past-a-boundary#import-or-require",
  "part-of-a-value-asserted#test-body",
  "process-global-used-in-place#debugger-statement",
  "process-global-used-in-place#direct-global-use",
  "prose-in-code#comment-prose",
  "rebinding#test-body",
  "shorthand-name#identifier-names",
  "strictness-weakened#exact-optional-property-types",
  "strictness-weakened#no-fallthrough-cases-in-switch",
  "strictness-weakened#no-implicit-override",
  "strictness-weakened#no-property-access-from-index-signature",
  "strictness-weakened#no-unchecked-indexed-access",
  "strictness-weakened#strict",
  "strictness-weakened#use-unknown-in-catch-variables",
  "test-steps-run-together#test-body",
  "text-past-its-reader#test-body",
  "throw-between-our-units#throw-statement",
  "throw-or-catch-in-a-test#throw-statement",
  "throw-or-catch-in-a-test#try-block",
  "tool-fetched-at-run-time#fetch-command",
  "type-declared-in-a-test#test-type-declaration",
  "type-derived-from-code#factory-return-types",
  "unit-without-a-running-test#companion-test-file",
  "untracked-escape#directive-pointers",
  "value-built-twice#test-body",
  "value-outside-its-test#test-body",
  "write-into-a-parameter#parameter-mutation",
];

describe("the typescript-floor line", () => {
  it("loads TypeScript 4.8.4 from the development install", async () => {
    const loaded = await loadParsePort({ peers: FLOOR_PEERS });

    assert(loaded.outcome === "ok");
    expect(loaded.value.syntaxApi.version).toBe("4.8.4");
  });
});

describe("the walker checks the conformance suite runs", () => {
  it("are exactly the bound catalogue's walker checks, so adding or removing one fails until this list follows", () => {
    const catalogue = readBoundCatalogue({
      ruleSet: "hone",
      inheritedRecordKinds: [],
      installRoot: INSTALL_ROOT,
      ruleSetRoot: INSTALL_ROOT,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      directory: createDefaultDirectoryPort({}),
    });
    assert(catalogue.outcome === "ok");
    assert(catalogue.value.held === "catalogue");

    const walkerChecks = mapCatalogueToEngineChecks({
      checks: catalogue.value.catalogue.checks,
      engine: "walker",
    });

    expect(walkerChecks).toEqual(WALKER_CHECKS);
  });
});

describe("the shipped walker runner conforms to its named examples", () => {
  it.each(WALKER_CHECKS)(
    "%s has no conformance failure over its flag and allow cases",
    async (check) => {
      const path = createDefaultPathPort({});
      const walkerRunner = namedChecksRunnerModuleSchema.parse(namedChecksRunner);

      const conformance = await runCheckConformance({
        ruleSet: TOOL_RULE_SET,
        check,
        engine: "walker",
        installRoot: INSTALL_ROOT,
        moduleExtension: ".ts",
        path,
        modules: createDefaultModuleLoaderPort({}),
        examples: createNamedCheckExamplesRepository({
          fileText: createDefaultFileTextPort({}),
          path,
        }),
        terms: (request) =>
          readVocabularyTerms({
            fileText: createDefaultFileTextPort({}),
            directory: createDefaultDirectoryPort({}),
            path,
            ...request,
          }),
        loadFailureDetail,
        enginePort: {
          load: vi
            .fn<NamedConformancePort["load"]>()
            .mockResolvedValue({ outcome: "ok", value: walkerRunner }),
          conform: namedCheckConformance,
        },
      });

      expect(conformance).toEqual({ outcome: "ok", value: [] });
    },
  );
});

describe("the shipped walker runner conforms to its named examples on TypeScript 4.8.4", () => {
  it.each(WALKER_CHECKS)(
    "%s has no conformance failure over its flag and allow cases",
    async (check) => {
      const path = createDefaultPathPort({});
      const floorRunner = namedChecksRunnerModuleSchema.parse(
        toolchainBoundNamedChecksRunner({
          fileScope: "tracked",
          projectedKinds: [],
          toolchain: loadParsePort({ peers: FLOOR_PEERS }),
          runnerOf: (parse) =>
            createWalkerRunner({
              fileText: createDefaultFileTextPort({}),
              modules: createDefaultModuleLoaderPort({}),
              path,
              parse,
              entryKind: createDefaultEntryKindPort({}),
            }),
        }),
      );

      const conformance = await runCheckConformance({
        ruleSet: TOOL_RULE_SET,
        check,
        engine: "walker",
        installRoot: INSTALL_ROOT,
        moduleExtension: ".ts",
        path,
        modules: createDefaultModuleLoaderPort({}),
        examples: createNamedCheckExamplesRepository({
          fileText: createDefaultFileTextPort({}),
          path,
        }),
        terms: (request) =>
          readVocabularyTerms({
            fileText: createDefaultFileTextPort({}),
            directory: createDefaultDirectoryPort({}),
            path,
            ...request,
          }),
        loadFailureDetail,
        enginePort: {
          load: vi
            .fn<NamedConformancePort["load"]>()
            .mockResolvedValue({ outcome: "ok", value: floorRunner }),
          conform: namedCheckConformance,
        },
      });

      expect(conformance).toEqual({ outcome: "ok", value: [] });
    },
  );
});
