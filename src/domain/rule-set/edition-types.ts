import type { Branded } from "../repository/branded.ts";
import type { EngineId } from "./identifier-types.ts";
import type { ClauseAddress } from "./upgrade/clause-address-types.ts";

export type Edition = Branded<string, "Edition">;

export type NonZeroDigit = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

export type Digit = "0" | NonZeroDigit;

export type WrittenEdition = NonZeroDigit | `${NonZeroDigit}${Digit}`;

export type ClauseEditions = {
  readonly declared: readonly Edition[];
  readonly default: Edition;
  readonly latest: Edition;
};

export type EditionReach = "reached" | "not-reached";

export type ClauseEditionReading = {
  readonly address: ClauseAddress;
  readonly mechanism: EngineId;
  readonly edition: Edition;
  readonly latest: Edition;
};
