import type { Branded } from "../repository/branded.ts";

export type Edition = Branded<string, "Edition">;

export type NonZeroDigit = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

export type Digit = "0" | NonZeroDigit;

export type WrittenEdition = NonZeroDigit | `${NonZeroDigit}${Digit}`;

export type DeclaredEditions = {
  readonly declared: readonly Edition[];
  readonly default: Edition;
  readonly latest: Edition;
};

export type EditionReach = "reached" | "not-reached";
