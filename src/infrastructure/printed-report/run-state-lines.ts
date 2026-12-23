import { qualifiedAddressOf } from "../../domain/language-layer/check-address.ts";
import type { Engine } from "../../domain/language-layer/symptom-catalogue.ts";
import { RECORDS_FOLDER } from "../../domain/records/hone-records/records-layout.ts";
import type { RecordsUnmeasured } from "../../domain/records/measurement/records-unmeasured.ts";
import type {
  EngineNotRun,
  MissingProjection,
  RunAssessment,
  RunProjectionProblem,
  RunUnmeasured,
  TypesNotRead,
} from "../../domain/report/run-report.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import type { SettingsNote, UnreadConventionKey } from "../../domain/settings/settings-note.ts";
import { TARGET_OPTION, TYPED_CHECKS_OPTION } from "../command-line/arguments/command-line.ts";
import { mapCheckToLine } from "./findings/finding-lines.ts";
import { mapFoundTreeFailureToText } from "./found-tree-failure-text.ts";
import { mapGitFaultToReasonText } from "./git-fault-text.ts";
import { counted, quoted } from "./printed-text.ts";
import { mapNotIncludedCauseToText, mapUnconfiguredCauseToText } from "./projection-cause-text.ts";

export type ProjectCommand = { readonly projectCommand: string };

const PASS_A_BASE = `pass ${TARGET_OPTION.name} with the branch this change lands on, such as origin/main, or set target in ${SETTINGS_FILE_NAME}`;

const LEAVE_FORFEITURE_ELSEWHERE = `leave forfeiture to another run with "forfeiture": "elsewhere" in ${SETTINGS_FILE_NAME} or --forfeiture elsewhere`;

type BaseNeeds = {
  readonly unchecked: string;
  readonly nextStep: string;
  readonly gitAttempt: string;
  readonly needs: string;
};

const BASE_NEEDS: Readonly<Record<RecordsUnmeasured["kind"], BaseNeeds>> = {
  "forfeiture-unmeasured": {
    unchecked: "debt cannot be checked for forfeiture",
    nextStep: `${PASS_A_BASE}, or ${LEAVE_FORFEITURE_ELSEWHERE}`,
    gitAttempt: "list the files changed since that revision",
    needs: `Hone needs that revision and the history back to where this branch left it, or ${LEAVE_FORFEITURE_ELSEWHERE}`,
  },
  "import-unmeasured": {
    unchecked: "carried records cannot be checked against it",
    nextStep: `${PASS_A_BASE}, or ${LEAVE_FORFEITURE_ELSEWHERE}`,
    gitAttempt: `read ${RECORDS_FOLDER} at that revision`,
    needs: `Hone needs ${RECORDS_FOLDER} as it was at that revision`,
  },
};

const createRecordsUnmeasuredLine = (request: {
  readonly unmeasured: RecordsUnmeasured;
}): string => {
  const { kind, base } = request.unmeasured;
  const needs = BASE_NEEDS[kind];
  switch (base.state) {
    case "not-given":
      return `${kind} no-base-revision: no base was given, so ${needs.unchecked}; ${needs.nextStep}`;
    case "git-failed":
      return `${kind} base-git-failed ${quoted({ text: base.revision })}: git could not ${needs.gitAttempt} ${mapGitFaultToReasonText(base.failure)}; ${needs.needs}`;
    case "found-tree-unreadable":
      return `${kind} found-tree-unreadable: ${mapFoundTreeFailureToText(base)}, so ${needs.unchecked}`;
    case "without-merge-base":
      return `${kind} base-without-merge-base ${quoted({ text: base.revision })}: that revision shares no history with HEAD in this clone, so ${needs.unchecked}; a shallow clone needs more history, such as from git fetch --unshallow`;
  }
};

const refreshStep = (request: ProjectCommand): string =>
  `run ${request.projectCommand} and commit every file it writes`;

type EngineRequest = ProjectCommand & { readonly problems: readonly RunProjectionProblem[] };

const sliceNote = (request: EngineRequest & { readonly engine: Engine }): string =>
  request.problems.some(
    (problem) => problem.scope === "slice" && problem.engine.name === request.engine.name,
  )
    ? `; the ${request.engine.name} lines under projection-problems name the package slices involved`
    : "";

const measuredNothingNextStep = (request: EngineRequest & { readonly engine: Engine }): string =>
  request.problems.some((problem) => problem.engine.name === request.engine.name)
    ? `the ${request.engine.name} lines under projection-problems name what to fix`
    : `check that the ${request.engine.name} configuration lints the files under check`;

export const projectionMissingLine = (
  request: ProjectCommand & { readonly unmeasured: MissingProjection },
): string => {
  const { engine } = request.unmeasured;
  return `${request.unmeasured.kind} ${engine.name} missing: ${request.unmeasured.file} is not written; ${refreshStep(request)}`;
};

const mapEngineNotRunToLine = (
  request: EngineRequest & { readonly unmeasured: EngineNotRun },
): string => {
  const { unmeasured } = request;
  const { engine } = unmeasured;
  switch (unmeasured.projection) {
    case "missing":
      return projectionMissingLine({ ...request, unmeasured });
    case "measured-nothing":
      return `${unmeasured.kind} ${engine.name} measured-nothing: the ${engine.name} engine measured no file in this run, so the records its checks answer were not judged, neither kept as answering nor removed as stale; ${measuredNothingNextStep({ ...request, engine })}`;
    case "not-included":
      return `${unmeasured.kind} ${engine.name} not-included: ${mapNotIncludedCauseToText(unmeasured)}${sliceNote({ ...request, engine })}`;
  }
};

const mapTypesNotReadToLine = (request: { readonly unmeasured: TypesNotRead }): string => {
  const { unmeasured } = request;
  const { kind, engine, reason } = unmeasured;
  switch (unmeasured.reason) {
    case "no-tsconfig":
      return `${kind} ${engine.name} ${reason} ${unmeasured.file}: no tsconfig.json covers this file, so the checks that need types did not run on it; include it in a tsconfig.json, or exclude it in ${SETTINGS_FILE_NAME}`;
    case "options-off": {
      const { tsconfig, options } = unmeasured;
      const check = qualifiedAddressOf({ ruleSet: unmeasured.ruleSet, address: unmeasured.check });
      return `${kind} ${engine.name} ${reason} ${tsconfig}: ${check} needs ${options.join(" and ")} on in this file, so it did not run on the ${counted({ count: unmeasured.files, noun: "file" })} it covers; turn ${options.length === 1 ? "it" : "them"} on, or take the check out of ${SETTINGS_FILE_NAME}`;
    }
    case "tsconfig-invalid":
      return `${kind} ${engine.name} ${reason} ${unmeasured.tsconfig}: the type checker refused this file and said ${quoted({ text: unmeasured.detail })}, so the checks that need types did not run on the ${counted({ count: unmeasured.files, noun: "file" })} it covers`;
    case "program-failed":
      return `${kind} ${engine.name} ${reason}: the type checker stopped and said ${quoted({ text: unmeasured.detail })}, so the checks that need types did not run on ${counted({ count: unmeasured.files, noun: "file" })}`;
  }
};

export const createUnmeasuredLine = (
  request: EngineRequest & { readonly unmeasured: RunUnmeasured },
): string => {
  const { unmeasured } = request;
  switch (unmeasured.kind) {
    case "forfeiture-unmeasured":
    case "import-unmeasured":
      return createRecordsUnmeasuredLine({ unmeasured });
    case "engine-not-run":
      return mapEngineNotRunToLine({ ...request, unmeasured });
    case "types-not-read":
      return mapTypesNotReadToLine({ unmeasured });
  }
};

type SliceProblem = Extract<RunProjectionProblem, { readonly scope: "slice" }>;

const mapSliceProblemToReason = (
  request: ProjectCommand & { readonly problem: SliceProblem },
): string => {
  switch (request.problem.state) {
    case "out-of-date":
      return `that slice differs from what hone project writes now; ${refreshStep(request)}`;
    case "missing":
      return `that slice is not written; ${refreshStep(request)}`;
    case "not-included":
      return mapNotIncludedCauseToText(request.problem);
    case "unconfigured":
      return mapUnconfiguredCauseToText({
        ...request.problem,
        projectCommand: request.projectCommand,
      });
  }
};

export const projectionProblemLine = (
  request: ProjectCommand & { readonly problem: RunProjectionProblem },
): string => {
  const { problem } = request;
  switch (problem.scope) {
    case "projection":
      return `${problem.engine.name} ${problem.state}: ${problem.file} differs from what hone project writes now; ${refreshStep(request)}`;
    case "file":
      return `${problem.engine.name} left-over ${problem.file}: hone project no longer writes this file for the selected projection kind; run ${request.projectCommand} to remove it`;
    case "slice":
      return `${problem.engine.name} ${problem.state} ${problem.file}: ${mapSliceProblemToReason({ ...request, problem })}`;
  }
};

const createForfeitureAssessmentLine = (request: {
  readonly partial: Extract<RunAssessment, { readonly concern: "forfeiture" }>;
}): string => {
  const { partial } = request;
  const unchecked = `${counted({ count: partial.debts, noun: "debt record" })} not checked for forfeiture in this run`;
  switch (partial.assessedBy) {
    case "elsewhere":
      return `forfeiture elsewhere: ${unchecked}; a run given a base revision that assesses forfeiture checks them`;
    case "later-change":
      return `forfeiture later-change: ${unchecked}, because the base revision holds no ${SETTINGS_FILE_NAME}; a later change whose base holds it checks them`;
  }
};

export const createAssessmentLine = (request: { readonly partial: RunAssessment }): string => {
  const { partial } = request;
  switch (partial.concern) {
    case "forfeiture":
      return createForfeitureAssessmentLine({ partial });
    case "carried-standing":
      return `carried standing ${partial.assessedBy}: ${counted({ count: partial.carried, noun: "carried record" })} not checked against the base in this run; a run given a base revision checks them`;
    case "typed-checks":
      return `typed-checks ${partial.assessedBy}: ${counted({ count: partial.checks.length, noun: "check" })} that read types not run in this run: ${partial.checks.map((check) => mapCheckToLine({ check })).join(", ")}; a run without ${TYPED_CHECKS_OPTION.name} ${partial.assessedBy} runs them`;
  }
};

const NOTE_KEY_TEXTS: Readonly<Record<UnreadConventionKey, string>> = {
  generated: "generated",
  layers: "layers",
};

export const mapSettingsNoteToText = (request: { readonly note: SettingsNote }): string => {
  const { note } = request;
  switch (note.kind) {
    case "declared-not-read":
      return `${NOTE_KEY_TEXTS[note.key]} is declared; no check reads it yet`;
    case "invalid-confined-package":
      return `confinedOutsideDependencies lists ${quoted({ text: note.name })}, which cannot name a package`;
    case "unmatched-fixture":
      return `fixtures lists ${note.name}, which matches no folder this run checks`;
  }
};

export const settingsNoteLine = (request: { readonly note: SettingsNote }): string =>
  mapSettingsNoteToText(request);
