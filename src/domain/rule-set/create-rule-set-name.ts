import type { Result } from "../result.ts";
import type { RuleSetName } from "./identifier-types.ts";
import { isRuleSetName } from "./identifiers.ts";

type LowercaseLetter =
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "h"
  | "i"
  | "j"
  | "k"
  | "l"
  | "m"
  | "n"
  | "o"
  | "p"
  | "q"
  | "r"
  | "s"
  | "t"
  | "u"
  | "v"
  | "w"
  | "x"
  | "y"
  | "z";

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

type OnlyNameCharacters<Text extends string> = Text extends ""
  ? Text
  : Text extends `${LowercaseLetter | Digit | "-"}${infer Rest}`
    ? OnlyNameCharacters<Rest>
    : never;

export type StaticRuleSetName<Text extends string> = string extends Text
  ? never
  : Text extends `${LowercaseLetter}${infer Rest}`
    ? [OnlyNameCharacters<Rest>] extends [never]
      ? never
      : Text
    : never;

export type RuleSetNameRefused = { readonly kind: "not-a-rule-set-name" };

export const createRuleSetName = <Text extends string>(
  text: StaticRuleSetName<Text>,
): Result<RuleSetName, RuleSetNameRefused> =>
  isRuleSetName(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-rule-set-name" } };
