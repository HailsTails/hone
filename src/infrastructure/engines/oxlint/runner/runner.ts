import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import { createConformBatches } from "../../../../domain/runner/conform-batches.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
} from "../../../../domain/runner/runner-failure.ts";
import type { CheckCaseVerdict } from "../../../../domain/runner/runner-result-types.ts";
import type { TypeNeed } from "../../../../domain/runner/type-need.ts";
import type { AssessingRun } from "../../../../domain/settings/assessment.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  ChecksRunProjection,
  NamedChecksRunner,
  NamedChecksRunReport,
} from "../../protocol/checks/checks-runner-types.ts";
import { refuseAlongsideCases } from "../../protocol/checks/single-file-cases.ts";
import { createIncludeProjectionInstructions } from "./include-projection-instructions.ts";
import { observeProjection, type ScopeObservation } from "./projection/observe.ts";
import type { ProjectionRule } from "./projection/oxlint-projection.ts";
import {
  createProjectionPlan,
  type ProjectionPlan,
  readProjectedRule,
} from "./projection/project.ts";
import { findUntrackedConfig, OXLINT_PROJECTION } from "./projection/scopes.ts";
import { listKeptReports } from "./report-filter.ts";
import { UNTYPED_RULES } from "./rule-type-need.ts";
import { readOxlintScriptExceptions } from "./script-exceptions.ts";
import { createPieceFailure, listPeerFolders, mapRulesToTypeNeed } from "./selected-rule.ts";
import { runConfiguredOxlint } from "./toolchain/configured-oxlint.ts";
import { createDisableInspectionSegments } from "./toolchain/disable-inspection.ts";
import { type LoadTypedOxlint, loadTypedOxlint } from "./toolchain/load-typed-oxlint.ts";
import { runOxlint, type RunOxlint } from "./toolchain/oxlint-port.ts";
import { readOxlintToolchain, type OxlintToolchain } from "./toolchain/oxlint-toolchain.ts";
import { readTypeAwareRules, type ReadTypeAwareRules } from "./toolchain/type-aware-rules.ts";

const path = createDefaultPathPort({});

type TypedToolchainPorts = Pick<OxlintRunnerPorts, "readToolchain" | "readTypeAwareRules">;

const readRunnerToolchain = (request: {
  readonly ports: TypedToolchainPorts;
  readonly folder: AbsolutePath;
  readonly rules: readonly ProjectionRule[];
  readonly typeNeed: TypeNeed;
}): OxlintToolchain => {
  const { ports, folder, typeNeed } = request;
  const peerFolders = listPeerFolders(request.rules.map(({ rule }) => rule));
  const toolchain = ports.readToolchain({ folder, peerFolders, typeNeed });
  if (toolchain.outcome === "failed" || typeNeed === "needs-no-types") return toolchain;
  const typeAware = ports.readTypeAwareRules({ cli: toolchain.value, folder });
  if (typeAware.outcome === "failed") return typeAware;
  const refused = request.rules.find(
    ({ rule }) => rule.kind === "typed" && !typeAware.value.has(rule.id),
  );
  return refused === undefined
    ? toolchain
    : createPieceFailure({
        pieceRoot: refused.binding.pieceRoot,
        detail: `The installed Oxlint lists no type-aware rule ${refused.rule.id}; name one it lists, or one of ${UNTYPED_RULES.join(", ")}`,
      });
};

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
  readonly typeNeed: TypeNeed;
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
    inapplicable: request.observations.flatMap(({ inapplicable }) => inapplicable),
    ...(request.typeNeed === "needs-types"
      ? { withoutTypes: request.observations.flatMap(({ withoutTypes }) => withoutTypes) }
      : {}),
    nativeExceptions: [
      ...request.observations.flatMap(({ nativeExceptions }) => nativeExceptions),
      ...request.scriptExceptions,
    ],
  };
};

const createUntrackedConfigFailure = (config: string): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: {
    kind: "tool-failed",
    detail: {
      kind: "unconverted",
      text: `Track the Oxlint configuration at ${config} before running Hone`,
    },
  },
});

const observeScopes = async (request: {
  readonly run: NamedEngineRunRequest;
  readonly ports: OxlintRunnerPorts;
  readonly plan: ProjectionPlan;
  readonly typeNeed: TypeNeed;
}): Promise<Result<NamedChecksRunReport, RunnerFailure>> => {
  const { run, ports, plan, typeNeed } = request;
  const { repoRoot, installRoot, testFiles, trackedPaths, generated } = run;
  const { scopes, rules } = plan;
  const disableConfiguration = path.join({
    segments: createDisableInspectionSegments({ installRoot }),
  });
  let toolchain: OxlintToolchain | undefined;
  const resolveCli = () =>
    (toolchain ??= readRunnerToolchain({ ports, folder: repoRoot, rules, typeNeed }));
  const typed = await ports.loadTyped({ installRoot, typeNeed, typedChecks: run.typedChecks });
  if (typed.outcome === "failed") return typed;
  const scan = { ...ports, repoRoot, rules, resolveCli, disableConfiguration };
  const observed = gatheredOutcomes({
    outcomes: scopes.map((scope) =>
      listedOutcome({
        outcome: observeProjection({ ...scan, scope, testFiles, generated, runTyped: typed.value }),
      }),
    ),
  });
  if (observed.outcome === "failed") return observed;
  const scripts = readOxlintScriptExceptions({ ...scan, trackedPaths, scopes });
  if (scripts.outcome === "failed") return scripts;
  const report = { observations: observed.value, scriptExceptions: scripts.value, typeNeed };
  return { outcome: "ok", value: createReport(report) };
};

const mapRequestToTypeNeed = (request: {
  readonly typedChecks?: AssessingRun | undefined;
  readonly rules: readonly ProjectionRule[];
}): TypeNeed =>
  request.typedChecks === "elsewhere"
    ? "needs-no-types"
    : mapRulesToTypeNeed(request.rules.map(({ rule }) => rule));

const createRun =
  (ports: OxlintRunnerPorts) =>
  async (request: NamedEngineRunRequest): Promise<Result<NamedChecksRunReport, RunnerFailure>> => {
    const untracked = findUntrackedConfig({
      ...request,
      exists: (file) =>
        ports.fileText.exists({ path: path.join({ segments: [request.repoRoot, file] }) }),
    });
    if (untracked !== undefined) return createUntrackedConfigFailure(untracked);
    const planned = createProjectionPlan(request);
    return planned.outcome === "failed"
      ? planned
      : observeScopes({
          run: request,
          ports,
          plan: planned.value,
          typeNeed: mapRequestToTypeNeed({ ...request, rules: planned.value.rules }),
        });
  };

const project = (
  request: NamedEngineRunRequest,
): Promise<Result<readonly ProjectionEntry[], RunnerFailure>> => {
  const planned = createProjectionPlan(request);
  return Promise.resolve(
    planned.outcome === "failed" ? planned : { outcome: "ok", value: planned.value.entries },
  );
};

type ConformPorts = TypedToolchainPorts & Pick<OxlintRunnerPorts, "lint">;

const lintRuleGroup = async (request: {
  readonly ports: ConformPorts;
  readonly workingDirectory: AbsolutePath;
  readonly group: readonly ProjectionRule[];
  readonly cases: readonly SourceCase[];
}): Promise<Result<readonly CheckCaseVerdict[], RunnerFailure>> => {
  const rules = request.group.map(({ rule }) => rule);
  const toolchain = readRunnerToolchain({
    ports: request.ports,
    folder: request.workingDirectory,
    rules: request.group,
    typeNeed: mapRulesToTypeNeed(rules),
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
            flaggedLines: listKeptReports({ leavesOut: rule.leavesOut, reports: linted.value })
              .filter((site) => site.index === index && site.rule === rule.id)
              .map(({ line }) => line),
          })),
        ),
      };
};

const createConform =
  (ports: ConformPorts) =>
  async ({
    bindings,
    cases,
  }: Parameters<NamedChecksRunner["conform"]>[0]): Promise<
    Result<readonly CheckCaseVerdict[], RunnerFailure>
  > => {
    const refused = refuseAlongsideCases({ cases });
    if (refused.outcome === "failed") return refused;
    const bound = gatheredOutcomes({
      outcomes: bindings.map((binding) =>
        listedOutcome({ outcome: readProjectedRule({ binding }) }),
      ),
    });
    if (bound.outcome === "failed") return bound;
    const workingDirectory = path.resolve({ path: "." });
    if (workingDirectory.outcome === "failed") {
      return {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: { kind: "unconverted", text: "Hone cannot resolve the working directory" },
        },
      };
    }
    const linted = await Promise.all(
      createConformBatches({ checks: bound.value, key: ({ rule }) => rule.id }).map((group) =>
        lintRuleGroup({ ports, workingDirectory: workingDirectory.value, group, cases }),
      ),
    );
    return gatheredOutcomes({ outcomes: linted });
  };

type OxlintRunnerPorts = {
  readonly lint: RunOxlint;
  readonly configured: typeof runConfiguredOxlint;
  readonly readToolchain: typeof readOxlintToolchain;
  readonly readTypeAwareRules: ReadTypeAwareRules;
  readonly loadTyped: LoadTypedOxlint;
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
  readTypeAwareRules,
  loadTyped: loadTypedOxlint,
  fileText: createDefaultFileTextPort({}),
});
