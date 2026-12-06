import type { Result } from "../result.ts";
import { isEdition } from "./edition-reach.ts";
import type { Digit, Edition, NonZeroDigit } from "./edition-types.ts";

type OnlyDigits<Text extends string> = Text extends ""
  ? Text
  : Text extends `${Digit}${infer Rest}`
    ? OnlyDigits<Rest>
    : never;

export type StaticEdition<Text extends string> = string extends Text
  ? never
  : Text extends `${NonZeroDigit}${infer Rest}`
    ? [OnlyDigits<Rest>] extends [never]
      ? never
      : Text
    : never;

export type EditionRefused = { readonly kind: "not-an-edition" };

export const createEdition = <Text extends string>(
  text: StaticEdition<Text>,
): Result<Edition, EditionRefused> =>
  isEdition(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-an-edition" } };
