import type { AnchorKind } from "../finding/anchor.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { SpecificEditions } from "../language-layer/specifics.ts";
import type { CheckScope } from "../rule-set/authored-rule-set-types.ts";
import { type CheckOptionBinding, resolveCheckOptions } from "../rule-set/check-options.ts";
import type { RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import type { Edition } from "../rule-set/edition-types.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { ConventionKey } from "../settings/conventions.ts";
import type { ReadonlyJsonValue } from "../settings/json-values/json-value.ts";
import {
  type HeldVocabulary,
  mapVocabularyToParts,
  type Vocabulary,
  type VocabularyPart,
} from "../vocabulary/vocabulary.ts";

export type CheckSettingValues = Readonly<Record<string, ReadonlyJsonValue>>;

type CheckBindingFields = {
  readonly address: CheckAddressText;
  readonly anchor: AnchorKind;
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly forms?: Readonly<Record<string, CheckAddressText>>;
  readonly conventions?: readonly ConventionKey[];
  readonly vocabulary?: HeldVocabulary;
  readonly scope?: CheckScope;
  readonly checkSettings: CheckSettingValues;
  readonly edition: Edition;
  readonly findingSpecificsFrom?: SpecificEditions;
};

export type LintCheckBinding = CheckBindingFields &
  CheckOptionBinding & {
    readonly engine: Exclude<EngineId, "walker">;
  };

export type CheckBinding =
  | LintCheckBinding
  | (CheckBindingFields & { readonly ruleSet: RuleSetIdentity; readonly engine: "walker" });

export const bindCheck = (
  request: Omit<CheckBindingFields, "scope" | "findingSpecificsFrom" | "vocabulary"> & {
    readonly scope?: CheckScope | undefined;
    readonly vocabularyRead?: {
      readonly vocabulary: Vocabulary;
      readonly parts: readonly VocabularyPart[];
    };
    readonly findingSpecificsFrom?: SpecificEditions | undefined;
    readonly ruleSet: RuleSetIdentity;
    readonly engine: EngineId;
  },
): CheckBinding => {
  const { engine, conventions, scope, findingSpecificsFrom, vocabularyRead, ...rest } = request;
  const read =
    vocabularyRead === undefined || vocabularyRead.parts.length === 0
      ? rest
      : { ...rest, vocabulary: mapVocabularyToParts(vocabularyRead) };
  const scoped = scope === undefined ? read : { ...read, scope };
  const declared =
    findingSpecificsFrom === undefined || Object.keys(findingSpecificsFrom).length === 0
      ? scoped
      : { ...scoped, findingSpecificsFrom };
  const fields =
    conventions === undefined || conventions.length === 0 ? declared : { ...declared, conventions };
  return engine === "walker"
    ? { ...fields, engine }
    : { ...fields, ...resolveCheckOptions(request), engine };
};
