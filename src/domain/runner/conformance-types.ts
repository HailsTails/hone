import type { CheckAddressText } from "../language-layer/check-address-text.ts";

export type CaseMismatch = {
  readonly caseName: string;
  readonly expectedLines: readonly number[];
  readonly flaggedLines: readonly number[];
};

export type CheckConformanceFailure = CaseMismatch & { readonly check: CheckAddressText };
