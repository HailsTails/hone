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

export const holdsDebtToCount = (request: {
  readonly counted: CountedChecks;
  readonly debt: Debt;
}): boolean => {
  const { counted, debt } = request;
  return debt.reach.reaches === "one-check"
    ? counted.checks.has(
        qualifiedAddressOf({
          ruleSet: debt.reach.check.symptom.ruleSet,
          address: checkAddressOf({ check: debt.reach.check }),
        }),
      )
    : counted.symptoms.has(debt.symptom.name);
};

export const holdsIssueToCount = (request: {
  readonly counted: CountedChecks;
  readonly issue: DebtComparisonIssue;
}): boolean => {
  const { counted, issue } = request;
  if ("check" in issue) return counted.checks.has(issue.check);
  return issue.kind === "whole-symptom" ? counted.symptoms.has(issue.symptom) : true;
};

export const filterCountedTotals = (request: {
  readonly counted: CountedChecks;
  readonly totals: readonly CheckTotal[];
}): readonly CheckTotal[] =>
  request.totals.filter(({ check }) => request.counted.checks.has(check));
