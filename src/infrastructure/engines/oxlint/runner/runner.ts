import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
} from "../../../../domain/runner/runner-failure.ts";
import type { CaseVerdict } from "../../../../domain/runner/runner-result-types.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  ChecksRunProjection,
  NamedChecksRunner,
  NamedChecksRunReport,
} from "../../protocol/checks/checks-runner-types.ts";
import { createIncludeProjectionInstructions } from "./include-projection-instructions.ts";
import { observeProjection, type ScopeObservation } from "./projection/observe.ts";
import { createProjectionPlan } from "./projection/project.ts";
import { findUntrackedConfig, OXLINT_PROJECTION } from "./projection/scopes.ts";
import { readOxlintScriptExceptions } from "./script-exceptions.ts";
import { listPeerFolders, readRule } from "./selected-rule.ts";
import { runConfiguredOxlint } from "./toolchain/configured-oxlint.ts";
import { createDisableInspectionSegments } from "./toolchain/disable-inspection.ts";
import { runOxlint, type RunOxlint } from "./toolchain/oxlint-port.ts";
import { readOxlintToolchain, type OxlintToolchain } from "./toolchain/oxlint-toolchain.ts";

const path = createDefaultPathPort({});

const instructionsForMissingConfiguration = (file: ScopeObservation["file"]): string => {
  const separator = file.lastIndexOf("/");
  const folder = separator === -1 ? "the repository root" : file.slice(0, separator);
  return `${folder} has no tracked Oxlint config; add and track one, or exclude files outside your intended scope and remove any obsolete projection`;
};

const createRootProjection = (root: ScopeObservation | undefined): ChecksRunProjection => {
  if (root === undefined || root.state === "unconfigured") return { projection: "none" };
  return root.state === "not-included"
    ? {
        projection: root.state,
        projectionFile: root.file,
        recovery: {
          kind: "engine-instructions",
          detail: createIncludeProjectionInstructions(root),
        },
      }
    : { projection: root.state, projectionFile: root.file };
};

const createReport = (request: {
  readonly observations: readonly ScopeObservation[];
  readonly scriptExceptions: readonly CheckNativeException[];
}): NamedChecksRunReport => {
  const root = request.observations.find(({ file }) => file === OXLINT_PROJECTION);
  return {
    ...createRootProjection(root),
    slices: request.observations.flatMap((observation): NamedChecksRunReport["slices"] => {
      const { file } = observation;
      if (observation.state === "unconfigured") {
        return [
          {
            file,
            state: observation.state,
            recovery: {
              kind: "engine-instructions",
              detail: instructionsForMissingConfiguration(file),
              afterwards: "project",
            },
          },
        ];
      }
      if (observation.state === "current" || file === OXLINT_PROJECTION) return [];
      if (observation.state === "not-included") {
        return [
          {
            file,
            state: observation.state,
            recovery: {
              kind: "engine-instructions",
              detail: createIncludeProjectionInstructions(observation),
            },
          },
        ];
      }
      return [{ file, state: observation.state }];
    }),
    nestedConfigurations: [],
    unprojectedFolders: [],
    misnamedRuleIds: [],
    hits: request.observations.flatMap(({ hits }) => hits),
    measured: request.observations.flatMap(({ measured }) => measured),
    inapplicable: [],
    nativeExceptions: [
      ...request.observations.flatMap(({ nativeExceptions }) => nativeExceptions),
      ...request.scriptExceptions,
    ],
  };
};

const createRun =
  (ports: OxlintRunnerPorts) =>
  async (request: NamedEngineRunRequest): Promise<Result<NamedChecksRunReport, RunnerFailure>> => {
    const untracked = findUntrackedConfig({
      ...request,
      exists: (file) =>
        ports.fileText.exists({ path: path.join({ segments: [request.repoRoot, file] }) }),
    });
    if (untracked !== undefined)
      return {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: `Track the Oxlint configuration at ${untracked} before running Hone`,
        },
      };
    const planned = createProjectionPlan(request);
    if (planned.outcome === "failed") return planned;
    const { scopes, rules } = planned.value;
    const peerFolders = listPeerFolders(rules.map(({ rule }) => rule));
    const disableConfiguration = path.join({
      segments: createDisableInspectionSegments({ installRoot: request.installRoot }),
    });
    let toolchain: OxlintToolchain | undefined;
    const resolveCli = () =>
      (toolchain ??= ports.readToolchain({ folder: request.repoRoot, peerFolders }));
    const observed = gatheredOutcomes({
      outcomes: scopes.map((scope) =>
        listedOutcome({
          outcome: observeProjection({
            ...ports,
            scope,
            rules,
            resolveCli,
            disableConfiguration,
            repoRoot: request.repoRoot,
            testFiles: request.testFiles,
          }),
        }),
      ),
    });
    if (observed.outcome === "failed") return observed;
    const scripts = readOxlintScriptExceptions({
      repoRoot: request.repoRoot,
      trackedPaths: request.trackedPaths,
      fileText: ports.fileText,
      rules,
      scopes,
      resolveCli,
      disableConfiguration,
    });
    if (scripts.outcome === "failed") return scripts;
    return {
      outcome: "ok",
      value: createReport({ observations: observed.value, scriptExceptions: scripts.value }),
    };
  };

const project = (
  request: NamedEngineRunRequest,
): Promise<Result<readonly ProjectionEntry[], RunnerFailure>> => {
  const planned = createProjectionPlan(request);
  return Promise.resolve(
    planned.outcome === "failed" ? planned : { outcome: "ok", value: planned.value.entries },
  );
};

const createConform =
  (ports: Pick<OxlintRunnerPorts, "lint" | "readToolchain">) =>
  async ({
    binding,
    cases,
  }: Parameters<NamedChecksRunner["conform"]>[0]): Promise<
    Result<readonly CaseVerdict[], RunnerFailure>
  > => {
    const rule = readRule({ binding });
    if (rule.outcome === "failed") return rule;
    const workingDirectory = path.resolve({ path: "." });
    if (workingDirectory.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "tool-failed", detail: "Hone cannot resolve the working directory" },
      };
    }
    const rules = [rule.value];
    const toolchain = ports.readToolchain({
      folder: workingDirectory.value,
      peerFolders: listPeerFolders(rules),
    });
    if (toolchain.outcome === "failed") return toolchain;
    const linted = await ports.lint({
      cli: toolchain.value,
      resolveFrom: workingDirectory.value,
      rules,
      sources: cases,
    });
    return linted.outcome === "failed"
      ? linted
      : {
          outcome: "ok",
          value: cases.map(({ name }, index) => ({
            caseName: name,
            flaggedLines: linted.value
              .filter((site) => site.index === index)
              .map(({ line }) => line),
          })),
        };
  };

type OxlintRunnerPorts = {
  readonly lint: RunOxlint;
  readonly configured: typeof runConfiguredOxlint;
  readonly readToolchain: typeof readOxlintToolchain;
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
};

export const createOxlintRunner = (
  ports: OxlintRunnerPorts,
): NamedChecksRunner & {
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: readonly ["inline-disable"];
} => {
  const run = createRun(ports);
  const conform = createConform(ports);
  return {
    fileScope: "typescript",
    projectedKinds: ["inline-disable"],
    run: (request) => run(request).then(mapFailureToFailures),
    conform: (request) => conform(request).then(mapFailureToFailures),
    project: (request) => project(request).then(mapFailureToFailures),
  };
};

export const namedChecksRunner = createOxlintRunner({
  lint: runOxlint,
  configured: runConfiguredOxlint,
  readToolchain: readOxlintToolchain,
  fileText: createDefaultFileTextPort({}),
});
