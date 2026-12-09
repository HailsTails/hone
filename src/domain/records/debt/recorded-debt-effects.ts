import type { IncreasedTotal } from "../answering/check-totals.ts";
import type { DebtOutcome } from "./debt-effects.ts";
import type { RecountedDebt, UnraisedDebt } from "./recounted-debt.ts";

export type RecordedDebtEffects = {
  readonly outcomes: readonly DebtOutcome[];
  readonly recounted: readonly RecountedDebt[];
  readonly unraised: readonly UnraisedDebt[];
  readonly increased: readonly IncreasedTotal[];
};
