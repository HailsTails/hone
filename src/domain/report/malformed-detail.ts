import type { ItemFault } from "../language-layer/item-fault.ts";
import type { VersionOneNamesFault } from "../rule-set/version-one-names-fault.ts";
import type { ParserText } from "./parser-text.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type ItemDetail = { readonly kind: "item"; readonly fault: ItemFault };

export type MalformedDetail =
  | ParserText
  | UnconvertedText
  | ItemDetail
  | { readonly kind: "version-one-names"; readonly faults: readonly VersionOneNamesFault[] };
