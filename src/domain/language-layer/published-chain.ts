import type { ChainUnheld } from "./chain-unheld.ts";
import type { Case, Check, Principle, Rule, Symptom } from "./symptom-catalogue.ts";

export type PublishedCheckChain = {
  readonly kind: "check";
  readonly check: Check;
  readonly symptom: Symptom;
};

export type PublishedSymptomChain = {
  readonly kind: "symptom";
  readonly symptom: Symptom;
  readonly checks: readonly Check[];
};

export type PublishedRuleChain = {
  readonly kind: "rule";
  readonly rule: Rule;
  readonly cases: readonly Case[];
  readonly symptoms: readonly Symptom[];
};

export type PublishedCaseChain = {
  readonly kind: "case";
  readonly case: Case;
  readonly symptoms: readonly Symptom[];
};

export type PublishedPrincipleChain = {
  readonly kind: "principle";
  readonly principle: Principle;
  readonly rules: readonly Rule[];
  readonly cases: readonly Case[];
  readonly symptoms: readonly Symptom[];
};

export type PublishedChain =
  | PublishedCheckChain
  | PublishedSymptomChain
  | PublishedRuleChain
  | PublishedCaseChain
  | PublishedPrincipleChain;

export type ChainNotRead = { readonly kind: "chain-not-read"; readonly detail: string };

export type ChainReadingFailure = ChainUnheld | ChainNotRead;
