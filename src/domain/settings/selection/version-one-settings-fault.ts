import type { FieldRefused } from "../../report/field-refused.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import type { CheckSettingsListing } from "../check-choices.ts";
import type { JsonKind } from "../json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";

export type ClauseSettingsFault =
  | { readonly kind: "clause-takes-no-settings"; readonly clause: ClauseAddress }
  | {
      readonly kind: "setting-not-taken";
      readonly clause: ClauseAddress;
      readonly setting: string;
      readonly taken: readonly string[];
    }
  | {
      readonly kind: "setting-of-another-kind";
      readonly clause: ClauseAddress;
      readonly setting: string;
      readonly expected: JsonKind;
    }
  | {
      readonly kind: "setting-not-a-choice";
      readonly clause: ClauseAddress;
      readonly setting: string;
      readonly choices: readonly ReadonlyJsonValue[];
    };

export type VersionOneSettingsFault =
  | FieldRefused
  | ClauseSettingsFault
  | { readonly kind: "waived-clauses-removed" }
  | {
      readonly kind: "assessment-unknown";
      readonly concern: string;
      readonly taken: readonly string[];
    }
  | {
      readonly kind: "settings-of-unrun-clause";
      readonly clause: ClauseAddress;
      readonly listing: CheckSettingsListing;
    }
  | { readonly kind: "clause-settings-given-twice"; readonly clause: ClauseAddress };
