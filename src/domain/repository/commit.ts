import type { Result } from "../result.ts";
import type { Commit } from "./commit-types.ts";

type HexDigit =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f";

type HexDigitCount<Text extends string, Counted extends readonly unknown[] = []> = Text extends ""
  ? Counted["length"]
  : Text extends `${HexDigit}${infer Rest}`
    ? HexDigitCount<Rest, [...Counted, unknown]>
    : "not-hex";

type CommitNameLength = 40 | 64;

export type StaticCommit<Text extends string> = string extends Text
  ? never
  : HexDigitCount<Text> extends CommitNameLength
    ? Text
    : never;

const COMMIT_NAME = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export const NOT_A_COMMIT = "not a complete lowercase commit name";

export const isCommit = (text: string): text is Commit => COMMIT_NAME.test(text);

export type CommitRefused = { readonly kind: "not-a-commit" };

export const createCommit = <Text extends string>(
  text: StaticCommit<Text>,
): Result<Commit, CommitRefused> =>
  isCommit(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-commit" } };
