import type { ShownPathOf } from "../../application/ports/installation/shown-path-of.ts";
import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import type {
  DebtComparisonIssue,
  FileWideLanding,
} from "../../domain/records/answering/debt-comparison.ts";
import {
  countFindingsByCheck,
  RUN_SECTION_NAMES,
  type RunSectionName,
  runSectionRoleOf,
  runVerdictOf,
} from "../../domain/report/report-sections.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import { ownedNameText } from "../../domain/rule-set/rule-set-identity.ts";
import { TOOL_IDENTITY } from "../../domain/rule-set/tool-identity.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import { mapResolvedBaseToLines } from "./base-lines.ts";
import {
  mapAnsweredToLine,
  mapCheckToLine,
  editionLine,
  mapForfeitureToLine,
  mapFindingToLine,
  mapHeldExceptionToLine,
  type NotedContent,
  type NotedEngines,
  mapCheckToNotRunLine,
  mapExceptionToUnrecordedLine,
} from "./findings/finding-lines.ts";
import { misnamedLine } from "./misnamed-lines.ts";
import { mapNestedRepositoryToLine } from "./nested-repository-lines.ts";
import { mapFileNotInGitToLine } from "./not-in-git-lines.ts";
import { projectionProblemLine } from "./projection-lines.ts";
import {
  mapIncreasedToLine,
  mapForfeitedToLine,
  mapLackingBindingToLine,
  mapUnreportedBindingToLine,
  type PruneCommand,
  mapPaidToLine,
  mapStaleToLine,
} from "./records/debt-lines.ts";
import { carriedLine, mapRecordNoteToLine, mapRefusedToLines } from "./records/record-lines.ts";
import { mapUnjudgedToLines } from "./records/unjudged-lines.ts";
import { createAssessmentLine, settingsNoteLine, createUnmeasuredLine } from "./run-state-lines.ts";
import { mapStaleExcludeToLine } from "./settings/exclude-lines.ts";
import { mapSymptomToLine } from "./symptoms/symptom-lines.ts";

export type RunReportRequest = PruneCommand & {
  readonly report: RunReport;
  readonly content: NotedContent;
  readonly engines: NotedEngines;
  readonly showPage: ShownPathOf;
  readonly projectCommand: string;
  readonly output: VersionTwoReportOutput;
};

export type RunReportTextRequest = RunReportRequest & { readonly base: ResolvedBase };

type SectionLines = (request: RunReportRequest) => readonly string[];

const SECTION_LINES: Readonly<Record<RunSectionName, SectionLines>> = {
  excluded: (request) => request.report.excluded,
  fixtures: (request) =>
    request.report.fixtures.map(
      (fixtureFolder) => `${fixtureFolder.folder} ${fixtureFolder.files}`,
    ),
  "nested-repositories": (request) =>
    request.report["nested-repositories"].map((folder) => mapNestedRepositoryToLine({ folder })),
  "not-in-git": (request) =>
    request.report["not-in-git"].map((notInGit) => mapFileNotInGitToLine({ notInGit })),
  "not-adopted": (request) =>
    request.report["not-adopted"].map((check) => mapCheckToLine({ check })),
  "not-run": (request) => request.report["not-run"].map((check) => mapCheckToNotRunLine({ check })),
  editions: (request) => request.report.editions.map((reading) => editionLine({ reading })),
  forfeitures: (request) =>
    request.report.forfeitures.map((reading) => mapForfeitureToLine({ reading })),
  findings: (request) =>
    request.report.findings.map((finding) =>
      mapFindingToLine({
        content: request.content,
        engines: request.engines,
        finding,
        showPage: request.showPage,
      }),
    ),
  answered: (request) =>
    request.report.answered.map((answered) =>
      mapAnsweredToLine({
        content: request.content,
        engines: request.engines,
        answered,
        showPage: request.showPage,
      }),
    ),
  held: (request) =>
    request.report.held.map((held) => mapHeldExceptionToLine({ engines: request.engines, held })),
  available: (request) => request.report.available.map((check) => mapCheckToLine({ check })),
  stale: (request) =>
    request.report.stale.map((stale) => {
      switch (stale.kind) {
        case "record":
          return mapStaleToLine({ stale: stale.record, pruneCommand: request.pruneCommand });
        case "exclude":
          return mapStaleExcludeToLine({
            exclude: stale.exclude,
            pruneCommand: request.pruneCommand,
          });
        case "lacking-binding":
          return mapLackingBindingToLine({
            lacking: stale.lacking,
            pruneCommand: request.pruneCommand,
          });
        case "unreported-binding":
          return mapUnreportedBindingToLine({ unreported: stale.unreported });
      }
    }),
  unjudged: (request) => mapUnjudgedToLines({ unjudged: request.report.unjudged }),
  forfeited: (request) =>
    request.report.forfeited.map((placed) =>
      mapForfeitedToLine({ placed, pruneCommand: request.pruneCommand }),
    ),
  unrecorded: (request) =>
    request.report.unrecorded.map((exception) =>
      mapExceptionToUnrecordedLine({ engines: request.engines, exception }),
    ),
  misnamed: (request) => request.report.misnamed.map((misnamed) => misnamedLine({ misnamed })),
  paid: (request) =>
    request.report.paid.map((paid) => mapPaidToLine({ paid, pruneCommand: request.pruneCommand })),
  refused: (request) => request.report.refused.flatMap((refused) => mapRefusedToLines({ refused })),
  unmeasured: (request) =>
    request.report.unmeasured.map((unmeasured) =>
      createUnmeasuredLine({
        projectCommand: request.projectCommand,
        unmeasured,
        problems: request.report["projection-problems"],
      }),
    ),
  "projection-problems": (request) =>
    request.report["projection-problems"].map((problem) =>
      projectionProblemLine({
        projectCommand: request.projectCommand,
        problem,
      }),
    ),
  assessment: (request) =>
    request.report.assessment.map((partial) => createAssessmentLine({ partial })),
  "settings-notes": (request) =>
    request.report["settings-notes"].map((note) => settingsNoteLine({ note })),
  "record-notes": (request) =>
    request.report["record-notes"].map((recordNote) => mapRecordNoteToLine({ recordNote })),
  carried: (request) => request.report.carried.map((listing) => carriedLine({ listing })),
  symptoms: (request) =>
    request.report.symptoms.map((address) => {
      const symptom = request.content.symptom(address);
      return symptom.outcome === "ok"
        ? mapSymptomToLine({ symptom: symptom.value, showPage: request.showPage })
        : ownedNameText(address);
    }),
};

type SectionCount = (request: { readonly report: RunReport }) => number;

const SECTION_COUNTS: Partial<Readonly<Record<RunSectionName, SectionCount>>> = {
  fixtures: (request) =>
    request.report.fixtures.reduce((files, fixtureFolder) => files + fixtureFolder.files, 0),
};

type PrintedSection = {
  readonly name: RunSectionName;
  readonly lines: readonly string[];
  readonly count: number;
};

const createPrintedSection = (request: {
  readonly name: RunSectionName;
  readonly run: RunReportRequest;
}): PrintedSection => {
  const lines = SECTION_LINES[request.name](request.run);
  return {
    name: request.name,
    lines,
    count: SECTION_COUNTS[request.name]?.({ report: request.run.report }) ?? lines.length,
  };
};

type SectionHeading = Pick<PrintedSection, "name" | "count">;

const mapSectionToHeading = (request: { readonly section: SectionHeading }): string =>
  `${request.section.name} (${request.section.count})`;

const countLine = (request: { readonly section: SectionHeading }): string => {
  const role = runSectionRoleOf({ section: request.section.name });
  return role === "failing"
    ? mapSectionToHeading(request)
    : `${mapSectionToHeading(request)} ${role}`;
};

const selectSectionOutput = (request: {
  readonly output: VersionTwoReportOutput;
  readonly name: RunSectionName;
}): "detail" | "count" | "omit" => {
  switch (request.output) {
    case "full":
      return "detail";
    case "actionable":
      return runSectionRoleOf({ section: request.name }) === "informational" ? "omit" : "detail";
    case "actionable-with-counts":
      return runSectionRoleOf({ section: request.name }) === "informational" ? "count" : "detail";
    case "counts":
      return "count";
    case "verdict-only":
      return "omit";
  }
};

const mapSectionToPrintedLines = (request: {
  readonly name: RunSectionName;
  readonly run: RunReportRequest;
}): readonly string[] => {
  const { name, run } = request;
  const output = selectSectionOutput({ name, output: run.output });
  if (output === "omit") return [];
  if (output === "count" && (name === "findings" || name === "answered")) {
    const count = run.report[name].length;
    return count === 0 ? [] : [countLine({ section: { name, count } })];
  }
  const section = createPrintedSection(request);
  if (section.lines.length === 0) return [];
  return output === "count"
    ? [countLine({ section })]
    : [mapSectionToHeading({ section }), ...section.lines];
};

export type AssessmentScope = "" | " (partial assessment)";

export const assessmentScopeOf = (request: { readonly report: RunReport }): AssessmentScope =>
  request.report.assessment.length === 0 ? "" : " (partial assessment)";

const verdictLine = (request: { readonly report: RunReport }): string =>
  `verdict: ${runVerdictOf(request)}${assessmentScopeOf(request)}`;

const createReportTailLines = (request: { readonly report: RunReport }): readonly string[] => [
  ...countFindingsByCheck({ findings: request.report.findings }).map(
    ({ check, count }) => `findings for ${check}: ${count}`,
  ),
  ...request.report.assessment.map((partial) => createAssessmentLine({ partial })),
  verdictLine(request),
];

export const renderRunSectionsText = (request: RunReportRequest): string =>
  RUN_SECTION_NAMES.flatMap((name) => mapSectionToPrintedLines({ name, run: request }))
    .map((line) => `${line}\n`)
    .join("") + renderDebtComparison(request);

export const mapRunReportToFailingLines = (
  request: Omit<RunReportRequest, "output">,
): readonly string[] =>
  RUN_SECTION_NAMES.filter((name) => runSectionRoleOf({ section: name }) === "failing")
    .map((name) => createPrintedSection({ name, run: { ...request, output: "full" } }))
    .filter((section) => section.lines.length > 0)
    .flatMap((section) => [mapSectionToHeading({ section }), ...section.lines]);

const FILE_WIDE_REPAIR = {
  "file-wide": `then run ${TOOL_IDENTITY.command} record-debt to write the count`,
  unread: "in a change that also fixes what it hid",
  "not-file-wide": "in a change that also fixes what it hid",
} as const satisfies Record<FileWideLanding, string>;

const mapDebtIssueToLine = (
  request: PruneCommand & { readonly issue: DebtComparisonIssue },
): string => {
  const { issue } = request;
  switch (issue.kind) {
    case "base-unavailable":
      return "landing records or changes could not be read. Fetch the landing history and update your branch to include the pinned landing commit.";
    case "base-refused":
      return "landing records could not be validated";
    case "projection-unmeasured":
      return "refresh the projection and restore measured coverage";
    case "coverage-unavailable":
      return `no verified file scope for ${issue.engines.join(", ")}. Run the check with its engine coverage available.`;
    case "no-checks":
      return "no checks selected";
    case "whole-symptom":
      switch (issue.held) {
        case "on-a-touched-file":
          return `${issue.file} ${issue.symptom}: its debt answers the whole symptom and holds no count per check, so a change cannot touch the file; in a change that does not touch it, run ${request.pruneCommand} to replace it with counted ${CHECK_ADDRESS_FORM} debt`;
        case "added-or-changed":
          return `${issue.file} ${issue.symptom}: debt answering the whole symptom was added or changed and holds no count per check; run ${request.pruneCommand} to replace it with counted ${CHECK_ADDRESS_FORM} debt`;
      }
    case "base-count-missing":
      return `${issue.file} ${issue.check}: landing count is missing`;
    case "head-record-changed":
      return `${issue.file} ${issue.check}: debt count ${issue.recorded ?? "missing"} differs from the ${issue.answered} findings this run answers with it`;
    case "unmeasured":
      return `${issue.file} ${issue.check}: no verified measurement`;
    case "suppressed":
      return `${issue.file} ${issue.check}: suppressed coverage`;
    case "file-wide-directive":
      return `${issue.file} ${issue.check}: suppressed coverage, as an inline exception reaches the end of the file; replace it with line-scoped ones, such as @ts-expect-error or eslint-disable-next-line, ${FILE_WIDE_REPAIR[issue.landing]}`;
    case "increased":
      return mapIncreasedToLine({ increased: issue });
  }
};

const renderDebtComparison = ({ report, output, pruneCommand }: RunReportRequest): string => {
  if (report.judged !== "counted-debt" || output === "verdict-only") return "";
  const { revision, issues } = report.debtComparison;
  const landing = revision === undefined ? "" : ` against ${revision}`;
  const heading = `debt comparison (${issues.length})${landing}\n`;
  return output === "counts"
    ? heading
    : `${heading}${issues.map((issue) => `${mapDebtIssueToLine({ issue, pruneCommand })}\n`).join("")}`;
};

export const renderRunReportText = (request: RunReportTextRequest): string => {
  const baseLines = mapResolvedBaseToLines(request)
    .map((line) => `${line}\n`)
    .join("");
  const sections = renderRunSectionsText(request);
  const tail = createReportTailLines(request)
    .map((line) => `${line}\n`)
    .join("");
  return `${baseLines}${sections}${tail}`;
};
