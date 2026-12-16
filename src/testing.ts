import * as checkConformance from "./application/conformance/check-conformance.ts";
import type {
  RunCheckConformance,
  ReadCheckUnderTest,
  CreateRepoPath,
} from "./application/conformance/conformance-testing-types.ts";
import { moduleExtensionOf } from "./application/ports/host/module-extension.ts";
import type { SettingsSources } from "./application/ports/settings-sources.ts";
import { mapEntryToInstallRoot } from "./infrastructure/command-line/installation/install-root.ts";
import { createNamedCheckExamplesRepository } from "./infrastructure/content-files/rule-sets/named-check-examples.ts";
import { readVocabularyTerms } from "./infrastructure/content-files/vocabulary/read-vocabulary-terms.ts";
import { namedCheckConformance } from "./infrastructure/engines/protocol/conformance.ts";
import { createRunnerLoader } from "./infrastructure/engines/protocol/engine-run/engine-run.ts";
import { runnerModuleAt } from "./infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createDefaultDirectoryPort } from "./infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "./infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";
import { loadFailureDetail } from "./infrastructure/printed-report/load-failures/load-failure-text.ts";

export type { CheckBinding } from "./domain/runner/check-binding.ts";

export type {
  CaseUnderTest,
  CheckRequest,
  CheckConformanceFailure,
  CheckUnderTest,
  ConformanceSetupFailure,
  ConformanceSetupFailureKind,
  RuleSetUnderTest,
  TeamRuleSetUnderTest,
} from "./application/conformance/conformance-testing-types.ts";

const path = createDefaultPathPort({});

const moduleUrl = import.meta.url;

const installRoot = mapEntryToInstallRoot({ path, moduleUrl, entry: "api" });
const fileText = createDefaultFileTextPort({});
const modules = createDefaultModuleLoaderPort({});
const directory = createDefaultDirectoryPort({});
const examples = createNamedCheckExamplesRepository({ fileText, path });
const terms: SettingsSources["terms"] = (request) =>
  readVocabularyTerms({ fileText, directory, path, ...request });
const load = createRunnerLoader({ runnerModuleOf: runnerModuleAt });

export const createRepoPath: CreateRepoPath = checkConformance.createRepoPath;

export const readCheckUnderTest: ReadCheckUnderTest = (request) =>
  installRoot.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "rule-set-unloadable",
          detail: loadFailureDetail({ failure: installRoot.error }),
        },
      }
    : checkConformance.readCheckUnderTest({
        ...request,
        installRoot: installRoot.value,
        path,
        examples,
        terms,
        loadFailureDetail,
      });

export const runCheckConformance: RunCheckConformance = (request) =>
  installRoot.outcome === "failed"
    ? Promise.resolve({
        outcome: "failed",
        error: {
          kind: "runner-unloadable",
          detail: loadFailureDetail({ failure: installRoot.error }),
        },
      })
    : checkConformance.runCheckConformance({
        ...request,
        installRoot: installRoot.value,
        examples,
        terms,
        loadFailureDetail,
        path,
        modules,
        enginePort: { load, conform: namedCheckConformance },
        moduleExtension: moduleExtensionOf({ moduleUrl }),
      });
