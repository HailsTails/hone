import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
} from "../../../../domain/runner/runner-failure.ts";
import type { CheckCaseVerdict } from "../../../../domain/runner/runner-result-types.ts";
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
import { listPeerFolders, readRule, type SelectedOxlintRule } from "./selected-rule.ts";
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

type BoundRule = { readonly binding: CheckBinding; readonly rule: SelectedOxlintRule };

const readBoundRule = (request: {
  readonly binding: CheckBinding;
}): Result<BoundRule, RunnerFailure> => {
  const rule = readRule(request);
  return rule.outcome === "failed"
    ? rule
    : { outcome: "ok", value: { binding: request.binding, rule: rule.value } };
};

const createDistinctRuleGroups = (bound: readonly BoundRule[]): readonly (readonly BoundRule[])[] =>
  bound.reduce<readonly (readonly BoundRule[])[]>((groups, next) => {
    const open = groups.findIndex((group) => group.every(({ rule }) => rule.id !== next.rule.id));
    return open === -1
      ? [...groups, [next]]
      : groups.map((group, index) => (index === open ? [...group, next] : group));
  }, []);

const lintRuleGroup = async (request: {
  readonly ports: Pick<OxlintRunnerPorts, "lint" | "readToolchain">;
  readonly workingDirectory: AbsolutePath;
  readonly group: readonly BoundRule[];
  readonly cases: readonly SourceCase[];
}): Promise<Result<readonly CheckCaseVerdict[], RunnerFailure>> => {
  const rules = request.group.map(({ rule }) => rule);
  const toolchain = request.ports.readToolchain({
    folder: request.workingDirectory,
    peerFolders: listPeerFolders(rules),
  });
  if (toolchain.outcome === "failed") return toolchain;
  const linted = await request.ports.lint({
    cli: toolchain.value,
    resolveFrom: request.workingDirectory,
    rules,
    sources: request.cases,
  });
  return linted.outcome === "failed"
    ? linted
    : {
        outcome: "ok",
        value: request.group.flatMap(({ binding, rule }) =>
          request.cases.map(({ name }, index) => ({
            check: binding.address,
            caseName: name,
            flaggedLines: linted.value
              .filter((site) => site.index === index && site.rule === rule.id)
              .map(({ line }) => line),
          })),
        ),
      };
};

const createConform =
  (ports: Pick<OxlintRunnerPorts, "lint" | "readToolchain">) =>
  async ({
    bindings,
    cases,
  }: Parameters<NamedChecksRunner["conform"]>[0]): Promise<
    Result<readonly CheckCaseVerdict[], RunnerFailure>
  > => {
    const bound = gatheredOutcomes({
      outcomes: bindings.map((binding) => listedOutcome({ outcome: readBoundRule({ binding }) })),
    });
    if (bound.outcome === "failed") return bound;
    const workingDirectory = path.resolve({ path: "." });
    if (workingDirectory.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "tool-failed", detail: "Hone cannot resolve the working directory" },
      };
    }
    const linted = await Promise.all(
      createDistinctRuleGroups(bound.value).map((group) =>
        lintRuleGroup({ ports, workingDirectory: workingDirectory.value, group, cases }),
      ),
    );
    return gatheredOutcomes({ outcomes: linted });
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
