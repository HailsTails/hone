import type { Result } from "../../result.ts";
import type { Digit } from "../edition-types.ts";
import type { LowercaseLetter, UppercaseLetter } from "../name-grammar-types.ts";
import type { DisciplineId } from "./version-one-identifier-types.ts";
import { isDisciplineId } from "./version-one-identifiers.ts";

type OnlyDigits<Text extends string> = Text extends ""
  ? Text
  : Text extends `${Digit}${infer Rest}`
    ? OnlyDigits<Rest>
    : never;

type NonEmpty<Text extends string> = Text extends "" ? never : Text;

type NumberedWithOptionalLetter<Text extends string> =
  Text extends `${infer Number}${LowercaseLetter}`
    ? [OnlyDigits<NonEmpty<Number>>] extends [never]
      ? never
      : Text
    : [OnlyDigits<NonEmpty<Text>>] extends [never]
      ? never
      : Text;

type UppercasePrefix<Text extends string> =
  Text extends `${UppercaseLetter}${UppercaseLetter}${infer Rest}`
    ? Rest extends ""
      ? Text
      : Rest extends `${UppercaseLetter}${infer Last}`
        ? Last extends "" | UppercaseLetter
          ? Text
          : never
        : never
    : never;

export type StaticDisciplineId<Text extends string> = string extends Text
  ? never
  : Text extends `${infer Prefix}-${infer Numbered}`
    ? [UppercasePrefix<Prefix>] extends [never]
      ? never
      : [NumberedWithOptionalLetter<Numbered>] extends [never]
        ? never
        : Text
    : never;

export type DisciplineIdRefused = { readonly kind: "not-a-discipline-id" };

export const createDisciplineId = <Text extends string>(
  text: StaticDisciplineId<Text>,
): Result<DisciplineId, DisciplineIdRefused> =>
  isDisciplineId(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-discipline-id" } };
