import type { AnchorKind } from "../finding/anchor.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { SPECIFICS, type Specific, type SpecificEditions } from "../language-layer/specifics.ts";
import type { CheckScope } from "../rule-set/authored-rule-set-types.ts";
import { type CheckOptionBinding, resolveCheckOptions } from "../rule-set/check-options.ts";
import { mapEditionToReach } from "../rule-set/edition-reach.ts";
import type { Edition } from "../rule-set/edition-types.ts";
import {
  createFolderCheckOptions,
  type FolderCheckOptions,
} from "../rule-set/folder-check-options.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { createRuleSetFacts } from "../rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../rule-set/rule-set-identity-types.ts";
import type { FolderCasing } from "../settings/casing.ts";
import type { CheckSettingValues } from "../settings/clause-settings/check-setting-values.ts";
import type { ConventionKey } from "../settings/conventions.ts";
import type { TypeNeed } from "./type-need.ts";

type CheckBindingFields = {
  readonly address: CheckAddressText;
  readonly anchor: AnchorKind;
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly forms?: Readonly<Record<string, CheckAddressText>>;
  readonly conventions?: readonly ConventionKey[];
  readonly scope?: CheckScope;
  readonly typeNeed?: TypeNeed;
  readonly settingValues: CheckSettingValues;
  readonly edition: Edition;
  readonly findingSpecificsFrom?: SpecificEditions;
};

export type LintCheckBinding = CheckBindingFields &
  CheckOptionBinding & {
    readonly engine: Exclude<EngineId, "walker">;
    readonly folderOptions?: readonly FolderCheckOptions[];
  };

export type CheckBinding =
  | LintCheckBinding
  | (CheckBindingFields & { readonly ruleSet: RuleSetIdentity; readonly engine: "walker" });

export const bindCheck = (
  request: Omit<CheckBindingFields, "scope" | "findingSpecificsFrom"> & {
    readonly scope?: CheckScope | undefined;
    readonly findingSpecificsFrom?: SpecificEditions | undefined;
    readonly ruleSet: RuleSetIdentity;
    readonly engine: EngineId;
    readonly casing?: readonly FolderCasing[] | undefined;
  },
): CheckBinding => {
  const { engine, conventions, scope, findingSpecificsFrom, casing = [], ...rest } = request;
  const scoped = scope === undefined ? rest : { ...rest, scope };
  const declared =
    findingSpecificsFrom === undefined || Object.keys(findingSpecificsFrom).length === 0
      ? scoped
      : { ...scoped, findingSpecificsFrom };
  const fields =
    conventions === undefined || conventions.length === 0 ? declared : { ...declared, conventions };
  if (engine === "walker") return { ...fields, engine };
  const binding = { ...fields, ...resolveCheckOptions(request), engine };
  const folderOptions =
    createRuleSetFacts(request).checks === "pieces"
      ? []
      : createFolderCheckOptions({ address: request.address, casing });
  return folderOptions.length === 0 ? binding : { ...binding, folderOptions };
};

export const listReportedSpecifics = (request: {
  readonly binding: Pick<CheckBindingFields, "edition" | "findingSpecificsFrom">;
}): readonly Specific[] =>
  SPECIFICS.filter((specific) => {
    const introducedIn = request.binding.findingSpecificsFrom?.[specific];
    return (
      introducedIn !== undefined &&
      mapEditionToReach({ edition: request.binding.edition, introducedIn }) === "reached"
    );
  });
