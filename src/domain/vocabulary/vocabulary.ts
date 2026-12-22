import type { TermItem } from "../language-layer/authored-item-types.ts";
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { compareRuleSets } from "../rule-set/rule-set-facts.ts";

export type Term = TermItem & { readonly name: string };

export type NameEnding = { readonly word: string; readonly notEndingIn: readonly string[] };

export type Vocabulary = { readonly nameEndings: readonly NameEnding[] };

export type VocabularyPart = keyof Vocabulary;

export const VOCABULARY_PARTS = ["nameEndings"] as const satisfies readonly VocabularyPart[];

export type HeldVocabulary = { readonly [Part in VocabularyPart]?: Vocabulary[Part] };

const createNameEndings = (term: Term): readonly NameEnding[] =>
  term.kind === "name-ending" ? [{ word: term.word, notEndingIn: term.notEndingIn ?? [] }] : [];

export const createVocabulary = (request: {
  readonly chain: readonly (readonly Term[])[];
}): Vocabulary => {
  const settled = new Map(request.chain.flat().map((term) => [term.name, term] as const));
  return { nameEndings: [...settled.values()].flatMap(createNameEndings) };
};

export const mapVocabularyToParts = (request: {
  readonly vocabulary: Vocabulary;
  readonly parts: readonly VocabularyPart[];
}): HeldVocabulary =>
  Object.fromEntries(request.parts.map((part) => [part, request.vocabulary[part]]));

export const mapRuleSetsToVocabularyChain = (request: {
  readonly ruleSets: readonly ClauseAddress["ruleSet"][];
}): readonly ClauseAddress["ruleSet"][] => [
  TOOL_RULE_SET,
  ...request.ruleSets.filter(
    (ruleSet) => compareRuleSets({ left: ruleSet, right: TOOL_RULE_SET }) === "different",
  ),
];
