import type { Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  RunMeasurement,
  RunMeasurements,
} from "../../../domain/records/measurement/measured-at.ts";
import type {
  EngineNotRun,
  MissingProjection,
  RunProjectionProblem,
  RunUnmeasured,
  TypesNotRead,
} from "../../../domain/report/run-report.ts";
import { typescriptFilesOf } from "../../../domain/repository/checked-tree.ts";
import { excludeProjectionOutputs } from "../../../domain/repository/projection-outputs.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { GeneratedFiles } from "../../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../../domain/settings/folder-fixtures.ts";
import { createGeneratedReaders } from "../../../domain/settings/generated.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";

export type SelectedEngineCheck = Pick<CheckBinding, "address" | "engine" | "conventions">;

export type EngineMeasurement =
  | "measured-something"
  | "measured-nothing"
  | "nothing-selected"
  | "nothing-to-measure";

export const engineMeasurementOf = (request: {
  readonly run: RunMeasurement;
  readonly inReach: readonly RepoPath[];
}): EngineMeasurement => {
  if (request.run.selected.length === 0) {
    return "nothing-selected";
  }
  if (request.inReach.length === 0) {
    return "nothing-to-measure";
  }
  return request.run.measured.length === 0 ? "measured-nothing" : "measured-something";
};

const createRunMeasurement = (request: {
  readonly run: NamedEngineRun;
  readonly selected: readonly SelectedEngineCheck[];
}): RunMeasurement => {
  const running = request.selected.filter(({ engine }) => engine === request.run.engine);
  return {
    engine: request.run.engine,
    selected: running.map(({ address }) => address),
    generatedReaders: [...createGeneratedReaders({ checks: running })],
    measured: request.run.measured,
    inapplicable: request.run.coverage.kind === "scoped" ? request.run.coverage.inapplicable : [],
  };
};

export const createRunMeasurements = (request: {
  readonly runs: readonly NamedEngineRun[];
  readonly selected: readonly SelectedEngineCheck[];
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly generated: readonly GeneratedFiles[];
  readonly nestedRepositories: readonly RepoPath[];
}): RunMeasurements => ({
  runs: request.runs.map((run) => createRunMeasurement({ run, selected: request.selected })),
  tracked: request.tracked,
  excluded: request.excluded,
  fixtures: request.fixtures,
  generated: request.generated,
  nestedRepositories: request.nestedRepositories,
});

const listFilesInScope = (request: {
  readonly files: readonly RepoPath[];
  readonly coverage: NamedEngineRun["coverage"];
}): readonly RepoPath[] => {
  const { coverage } = request;
  if (coverage.kind === "scope-unavailable") return request.files;
  const candidates = new Set(coverage.candidateFiles);
  return request.files.filter((file) => candidates.has(file));
};

const measuredNothingOf = (request: {
  readonly engine: Engine;
  readonly measurement: RunMeasurement;
  readonly tracked: readonly RepoPath[];
  readonly comparedOutputs: readonly RepoPath[];
  readonly coverage: NamedEngineRun["coverage"];
}): readonly EngineNotRun[] => {
  const inReach = excludeProjectionOutputs({
    files: listFilesInScope({
      files: typescriptFilesOf({ tracked: request.tracked }),
      coverage: request.coverage,
    }),
    outputs: new Set(request.comparedOutputs),
  });
  return engineMeasurementOf({ run: request.measurement, inReach }) === "measured-nothing"
    ? [{ kind: "engine-not-run", engine: request.engine, projection: "measured-nothing" }]
    : [];
};

const listEngineNotRuns = (request: {
  readonly run: NamedEngineRun;
  readonly selected: readonly SelectedEngineCheck[];
  readonly tracked: readonly RepoPath[];
}): readonly EngineNotRun[] => {
  const engine = { name: request.run.engine };
  switch (request.run.projection) {
    case "missing":
      return [
        { kind: "engine-not-run", engine, projection: "missing", file: request.run.projectionFile },
      ];
    case "not-included":
      return [
        {
          kind: "engine-not-run",
          engine,
          projection: "not-included",
          file: request.run.projectionFile,
          cause: request.run.cause,
        },
      ];
    case "none":
      return [];
    case "current":
    case "current-with-file":
    case "out-of-date":
      return measuredNothingOf({
        engine,
        measurement: createRunMeasurement(request),
        tracked: request.tracked,
        comparedOutputs: request.run.comparedOutputs,
        coverage: request.run.coverage,
      });
  }
};

const projectionProblemOf = (request: {
  readonly engine: Engine;
  readonly run: NamedEngineRun;
}): readonly RunProjectionProblem[] =>
  request.run.projection === "out-of-date"
    ? [
        {
          scope: "projection",
          engine: request.engine,
          state: "out-of-date",
          file: request.run.projectionFile,
        },
      ]
    : [];

const mapRunToProblems = (request: {
  readonly run: NamedEngineRun;
}): readonly RunProjectionProblem[] => {
  const engine = { name: request.run.engine };
  return [
    ...projectionProblemOf({ engine, run: request.run }),
    ...request.run.slices.map((problem): RunProjectionProblem =>
      problem.state === "left-over"
        ? { ...problem, scope: "file", engine }
        : { ...problem, scope: "slice", engine },
    ),
  ];
};

const mapRunToTypesNotRead = (run: NamedEngineRun): readonly TypesNotRead[] =>
  (run.withoutTypes ?? []).map((unread) => ({
    ...unread,
    kind: "types-not-read",
    engine: { name: run.engine },
  }));

export const listUnmeasuredEngines = (request: {
  readonly runs: readonly NamedEngineRun[];
  readonly selected: readonly SelectedEngineCheck[];
  readonly tracked: readonly RepoPath[];
}): readonly (EngineNotRun | TypesNotRead)[] =>
  request.runs.flatMap((run): readonly (EngineNotRun | TypesNotRead)[] => {
    const { selected, tracked } = request;
    const typesNotRead = mapRunToTypesNotRead(run);
    const notRun = listEngineNotRuns({ run, selected, tracked });
    return typesNotRead.length === 0
      ? notRun
      : [...notRun.filter(({ projection }) => projection !== "measured-nothing"), ...typesNotRead];
  });

export const engineProblemsOf = (request: {
  readonly runs: readonly NamedEngineRun[];
}): readonly RunProjectionProblem[] => request.runs.flatMap((run) => mapRunToProblems({ run }));

type RefreshableProjection = RunProjectionProblem | MissingProjection;

const refreshableProblemOf = (request: {
  readonly problem: RunProjectionProblem;
}): RefreshableProjection | undefined => {
  const { problem } = request;
  switch (problem.scope) {
    case "projection":
    case "file":
      return problem;
    case "slice":
      switch (problem.state) {
        case "out-of-date":
        case "missing":
          return problem;
        case "not-included":
        case "unconfigured":
          return undefined;
      }
  }
};

const refreshableUnmeasuredOf = (request: {
  readonly unmeasured: RunUnmeasured;
}): RefreshableProjection | undefined => {
  const { unmeasured } = request;
  if (unmeasured.kind !== "engine-not-run") {
    return undefined;
  }
  switch (unmeasured.projection) {
    case "missing":
      return unmeasured;
    case "not-included":
    case "measured-nothing":
      return undefined;
  }
};

export const refreshableProjectionOf = (request: {
  readonly problems: readonly RunProjectionProblem[];
  readonly unmeasured: readonly RunUnmeasured[];
}): RefreshableProjection | undefined =>
  request.unmeasured
    .map((unmeasured) => refreshableUnmeasuredOf({ unmeasured }))
    .concat(request.problems.map((problem) => refreshableProblemOf({ problem })))
    .find((refreshable) => refreshable !== undefined);
