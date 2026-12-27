import type {
  FailingRunSection,
  RunFailureSummary,
  RunVerdict,
} from "../../src/domain/report/report-sections.ts";
import type { AssessmentScope } from "../../src/infrastructure/printed-report/run-report-text.ts";

type SelfCheckLineRequest = {
  readonly sections: readonly FailingRunSection[];
  readonly scope: AssessmentScope;
};

const mapSectionToText = (section: FailingRunSection): string =>
  `${section.name === "debtComparison" ? "debt comparison" : section.name} (${section.count})`;

const SELF_CHECK_LINES: {
  readonly [Verdict in RunVerdict]: (request: SelfCheckLineRequest) => string;
} = {
  pass: ({ scope }) => `self-check: pass${scope}, no failing section holds an entry`,
  fail: ({ sections, scope }) =>
    `self-check: fail${scope}, failing sections hold entries: ${sections.map(mapSectionToText).join(", ")}`,
};

export const mapRunSummaryToSelfCheckLine = (request: {
  readonly summary: RunFailureSummary;
  readonly scope: AssessmentScope;
}): string =>
  SELF_CHECK_LINES[request.summary.verdict]({
    sections: request.summary.sections,
    scope: request.scope,
  });
