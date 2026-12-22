import type { VersionOneNamesFault } from "../rule-set/version-one-names-fault.ts";
import type { ParserText } from "./parser-text.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type MalformedDetail =
  | ParserText<"json">
  | UnconvertedText
  | { readonly kind: "version-one-names"; readonly faults: readonly VersionOneNamesFault[] };
