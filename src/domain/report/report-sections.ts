import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../language-layer/check-address.ts";
import type { RunReport, RunReportSections } from "./run-report.ts";

export type RunSectionName = keyof RunReportSections;

export type RunSectionRole = "failing" | "next-step" | "informational" | "guidance";

export type RunVerdict = "pass" | "fail";

const RUN_SECTION_ROLES: Readonly<Record<RunSectionName, RunSectionRole>> = {
  excluded: "informational",
  fixtures: "informational",
  "nested-repositories": "informational",
  "not-in-git": "informational",
  "not-adopted": "informational",
  "not-run": "informational",
  "left-to-review": "informational",
  editions: "informational",
  forfeitures: "informational",
  findings: "failing",
  answered: "informational",
  held: "informational",
  available: "informational",
  stale: "failing",
  unjudged: "informational",
  forfeited: "failing",
  unrecorded: "failing",
  misnamed: "failing",
  paid: "next-step",
  refused: "failing",
  unmeasured: "failing",
  "projection-problems": "failing",
  assessment: "informational",
  "settings-notes": "informational",
  "record-notes": "informational",
  carried: "informational",
  symptoms: "guidance",
};

export const RUN_SECTION_NAMES: readonly RunSectionName[] = [
  "excluded",
  "fixtures",
  "nested-repositories",
  "not-in-git",
  "not-adopted",
  "not-run",
  "left-to-review",
  "editions",
  "forfeitures",
  "findings",
  "answered",
  "held",
  "available",
  "stale",
  "unjudged",
  "forfeited",
  "unrecorded",
  "misnamed",
  "paid",
  "refused",
  "unmeasured",
  "assessment",
  "settings-notes",
  "record-notes",
  "carried",
  "symptoms",
  "projection-problems",
];

export const runSectionRoleOf = (request: { readonly section: RunSectionName }): RunSectionRole =>
  RUN_SECTION_ROLES[request.section];

type FindingCount = {
  readonly check: CheckAddressText;
  readonly count: number;
};

export const countFindingsByCheck = (request: {
  readonly findings: RunReportSections["findings"];
}): readonly FindingCount[] =>
  [
    ...Map.groupBy(request.findings, ({ check, ruleSet }) =>
      qualifiedAddressOf({ ruleSet, address: check }),
    ),
  ].map(([check, findings]) => ({ check, count: findings.length }));

export type FailingRunSection = {
  readonly name: RunSectionName | "debtComparison";
  readonly count: number;
};

export type RunFailureSummary = {
  readonly verdict: RunVerdict;
  readonly sections: readonly FailingRunSection[];
};

export const summariseRunFailures = ({
  report,
}: {
  readonly report: RunReport;
}): RunFailureSummary => {
  const sections: FailingRunSection[] = RUN_SECTION_NAMES.filter(
    (name) => runSectionRoleOf({ section: name }) === "failing" && report[name].length > 0,
  ).map((name) => ({ name, count: report[name].length }));
  if (report.judged === "counted-debt" && report.debtComparison.issues.length > 0) {
    sections.push({ name: "debtComparison", count: report.debtComparison.issues.length });
  }
  return { verdict: sections.length === 0 ? "pass" : "fail", sections };
};

export const runVerdictOf = (request: { readonly report: RunReport }): RunVerdict =>
  summariseRunFailures(request).verdict;
