import * as checkConformance from "./application/conformance/check-conformance.ts";
import type {
  RunCheckConformance,
  ReadCheckUnderTest,
  CreateRepoPath,
} from "./application/conformance/conformance-testing-types.ts";
import { moduleExtensionOf } from "./application/ports/host/module-extension.ts";
import { createNamedCheckExamplesRepository } from "./infrastructure/content-files/rule-sets/named-check-examples.ts";
import { runBindingConformance } from "./infrastructure/engines/protocol/conformance.ts";
import { createRunnerLoader } from "./infrastructure/engines/protocol/engine-run/engine-run.ts";
import { runnerModuleAt } from "./infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { mapEntryToInstallRoot } from "./infrastructure/node/modules/install-root.ts";
import { createDefaultModuleLoaderPort } from "./infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";
import {
  mapConformanceSetupProblemToFailure,
  mapSetupResultToPublished,
} from "./infrastructure/printed-report/conformance-setup-problem-text.ts";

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
const examples = createNamedCheckExamplesRepository({ fileText, path });
const load = createRunnerLoader({ runnerModuleOf: runnerModuleAt });

export const createRepoPath: CreateRepoPath = (request) =>
  mapSetupResultToPublished({ result: checkConformance.createRepoPath(request) });

export const readCheckUnderTest: ReadCheckUnderTest = (request) =>
  installRoot.outcome === "failed"
    ? {
        outcome: "failed",
        error: mapConformanceSetupProblemToFailure({
          problem: { kind: "rule-set-unloadable", failure: installRoot.error },
        }),
      }
    : mapSetupResultToPublished({
        result: checkConformance.readCheckUnderTest({
          ...request,
          installRoot: installRoot.value,
          path,
          examples,
        }),
      });

export const runCheckConformance: RunCheckConformance = (request) =>
  installRoot.outcome === "failed"
    ? Promise.resolve({
        outcome: "failed",
        error: mapConformanceSetupProblemToFailure({
          problem: { kind: "runner-unloadable", failure: installRoot.error },
        }),
      })
    : checkConformance
        .runCheckConformance({
          ...request,
          installRoot: installRoot.value,
          examples,
          path,
          modules,
          enginePort: { load, conform: runBindingConformance },
          moduleExtension: moduleExtensionOf({ moduleUrl }),
        })
        .then((conformance) => mapSetupResultToPublished({ result: conformance }));
