import { type CheckAddressText, checkNamesOf } from "../../language-layer/check-address-text.ts";
import { checkAddressOf, qualifiedAddressOf } from "../../language-layer/check-address.ts";
import type { ForfeitureAssessment, OverrideForfeiture } from "../../settings/assessment.ts";
import type { ListedAddress } from "../../settings/listed-address.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import type { CheckTotal } from "./check-totals.ts";
import type { DebtComparisonIssue } from "./debt-comparison.ts";

export type CountedChecks = {
  readonly checks: ReadonlySet<CheckAddressText>;
  readonly symptoms: ReadonlySet<string>;
};

export type CheckForfeiture = {
  readonly address: ListedAddress;
  readonly forfeiture?: OverrideForfeiture;
};

export type CheckCounting =
  | { readonly counts: "none" }
  | { readonly counts: "every-check" }
  | { readonly counts: "some-checks"; readonly counted: CountedChecks };

const NO_CHECK: CheckCounting = { counts: "none" };

const EVERY_CHECK: CheckCounting = { counts: "every-check" };

const symptomNameOf = (address: ListedAddress): string =>
  checkNamesOf({ text: address.check })?.symptom ?? address.check;

export const createCheckCounting = (request: {
  readonly forfeiture: ForfeitureAssessment;
  readonly checks: readonly CheckForfeiture[];
}): CheckCounting => {
  const counted = request.checks.filter(
    (entry) => (entry.forfeiture ?? request.forfeiture) === "no-new-findings",
  );
  if (request.checks.length === 0) {
    return request.forfeiture === "no-new-findings" ? EVERY_CHECK : NO_CHECK;
  }
  if (counted.length === 0) return NO_CHECK;
  if (counted.length === request.checks.length) return EVERY_CHECK;
  const paying = new Set(
    request.checks.flatMap((entry) =>
      counted.includes(entry) ? [] : [symptomNameOf(entry.address)],
    ),
  );
  return {
    counts: "some-checks",
    counted: {
      checks: new Set(
        counted.map(({ address }) =>
          qualifiedAddressOf({ ruleSet: address.ruleSet, address: address.check }),
        ),
      ),
      symptoms: new Set(
        counted
          .map(({ address }) => symptomNameOf(address))
          .filter((symptom) => !paying.has(symptom)),
      ),
    },
  };
};

export type CountHolding = "held-to-count" | "pays-on-touch";

const holdingOf = (request: {
  readonly names: ReadonlySet<string>;
  readonly name: string;
}): CountHolding => (request.names.has(request.name) ? "held-to-count" : "pays-on-touch");

export const debtCountHoldingOf = (request: {
  readonly counted: CountedChecks;
  readonly debt: Debt;
}): CountHolding => {
  const { counted, debt } = request;
  return debt.reach.reaches === "one-check"
    ? holdingOf({
        names: counted.checks,
        name: qualifiedAddressOf({
          ruleSet: debt.reach.check.symptom.ruleSet,
          address: checkAddressOf({ check: debt.reach.check }),
        }),
      })
    : holdingOf({ names: counted.symptoms, name: debt.symptom.name });
};

const issueCountHoldingOf = (request: {
  readonly counted: CountedChecks;
  readonly issue: DebtComparisonIssue;
}): CountHolding => {
  const { counted, issue } = request;
  if ("check" in issue) return holdingOf({ names: counted.checks, name: issue.check });
  return issue.kind === "whole-symptom"
    ? holdingOf({ names: counted.symptoms, name: issue.symptom })
    : "held-to-count";
};

export const filterCountedIssues = (request: {
  readonly counted: CountedChecks;
  readonly issues: readonly DebtComparisonIssue[];
}): readonly DebtComparisonIssue[] =>
  request.issues.filter(
    (issue) => issueCountHoldingOf({ counted: request.counted, issue }) === "held-to-count",
  );

export const filterCountedTotals = (request: {
  readonly counted: CountedChecks;
  readonly totals: readonly CheckTotal[];
}): readonly CheckTotal[] =>
  request.totals.filter(({ check }) => request.counted.checks.has(check));
