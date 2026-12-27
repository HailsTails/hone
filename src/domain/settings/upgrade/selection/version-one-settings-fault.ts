import type { VersionOneFieldRefused } from "../../../report/upgrade/version-one-field-refused.ts";
import type { ClauseAddress } from "../../../rule-set/upgrade/clause-address-types.ts";
import type { CheckSettingsListing } from "../../check-choices.ts";
import type { DeclaredSettingRefusal } from "../../check-settings/check-setting-refusal.ts";

export type ClauseSettingRefused = {
  readonly kind: "clause-setting-refused";
  readonly clause: ClauseAddress;
  readonly refusal: DeclaredSettingRefusal;
};

export type VersionOneSettingsFault =
  | VersionOneFieldRefused
  | ClauseSettingRefused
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
