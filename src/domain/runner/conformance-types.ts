import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RunnerFailures } from "./runner-failure-types.ts";

export type CaseMismatch = {
  readonly caseName: string;
  readonly expectedLines: readonly number[];
  readonly flaggedLines: readonly number[];
};

export type CheckConformanceFailure = CaseMismatch & { readonly check: CheckAddressText };

export type CheckRunnerFailures = {
  readonly checks: readonly [CheckAddressText, ...CheckAddressText[]];
  readonly failures: RunnerFailures;
};
