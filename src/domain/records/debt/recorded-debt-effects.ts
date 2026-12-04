import type { DebtOutcome } from "./debt-effects.ts";
import type { RecountedDebt } from "./recounted-debt.ts";

export type RecordedDebtEffects = {
  readonly outcomes: readonly DebtOutcome[];
  readonly recounted: readonly RecountedDebt[];
};
