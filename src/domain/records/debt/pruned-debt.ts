import type { PrunableDebt } from "./prunable-debt.ts";
import type { RecountedDebt, UnraisedDebt } from "./recounted-debt.ts";

export type PrunedDebt = {
  readonly removed: readonly PrunableDebt[];
  readonly recounted: readonly RecountedDebt[];
  readonly unraised: readonly UnraisedDebt[];
};
