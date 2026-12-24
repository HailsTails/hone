import type { Result } from "../result.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type RepoPathVerdict = "repo-path" | "not-repo-path";

type UnwalkableSegments = readonly ["", ".", ".."];

type UnwalkableSegment = UnwalkableSegments[number];

const UNWALKABLE_SEGMENTS: UnwalkableSegments = ["", ".", ".."];

type Backslash = "\\";

type DriveLetter =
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
  | "z"
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H"
  | "I"
  | "J"
  | "K"
  | "L"
  | "M"
  | "N"
  | "O"
  | "P"
  | "Q"
  | "R"
  | "S"
  | "T"
  | "U"
  | "V"
  | "W"
  | "X"
  | "Y"
  | "Z";

type Written<Text extends string> = Text extends ""
  ? true
  : Text extends `${infer Character}${infer Rest}`
    ? string extends Character
      ? false
      : Written<Rest>
    : false;

type WalkableSegments<Text extends string> = Text extends `${infer Segment}/${infer Rest}`
  ? Segment extends UnwalkableSegment
    ? never
    : WalkableSegments<Rest>
  : Text extends UnwalkableSegment
    ? never
    : Text;

type OutsideTheRepository =
  | `/${string}`
  | `${DriveLetter}:${string}`
  | `${string}${Backslash}${string}`
  | `${string}\n${string}`
  | `${string}\r${string}`
  | `${string}\0${string}`;

export type StaticRepoPath<Text extends string> =
  Written<Text> extends true
    ? Text extends OutsideTheRepository
      ? never
      : [WalkableSegments<Text>] extends [never]
        ? never
        : Text
    : never;

const LEADING_DRIVE_LETTER = /^[A-Za-z]:/;

const LINE_BREAK_OR_NUL = /[\n\r\0]/;

export const NOT_A_REPO_PATH = "not a repo-relative path";

export const isRepoPathText = (request: { readonly text: string }): RepoPathVerdict =>
  request.text.isWellFormed() &&
  !request.text.startsWith("/") &&
  !LEADING_DRIVE_LETTER.test(request.text) &&
  !request.text.includes("\\") &&
  !LINE_BREAK_OR_NUL.test(request.text) &&
  request.text
    .split("/")
    .every((segment) => UNWALKABLE_SEGMENTS.every((unwalkable) => unwalkable !== segment))
    ? "repo-path"
    : "not-repo-path";

export const isRepoPath = (text: string): text is RepoPath =>
  isRepoPathText({ text }) === "repo-path";

export type RepoPathRefused = { readonly kind: "not-a-repo-path" };

export const createRepoPath = <Text extends string>(
  text: StaticRepoPath<Text>,
): Result<RepoPath, RepoPathRefused> =>
  isRepoPath(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-repo-path" } };
