import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import type { SymptomUnheld } from "../../language-layer/rule-content.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";

export type UpgradeRefusal =
  | { readonly kind: "clause-without-check"; readonly clause: string }
  | {
      readonly kind: "no-engine-on-mechanism";
      readonly check: string;
      readonly mechanism: EngineId;
    }
  | {
      readonly kind: "two-engines-on-mechanism";
      readonly check: string;
      readonly mechanism: EngineId;
      readonly engines: readonly string[];
    }
  | { readonly kind: "records-name-refused"; readonly name: string }
  | { readonly kind: "confined-packages-unreadable"; readonly clause: string }
  | SymptomUnheld;

export type UpgradeDrop = {
  readonly kind: "file-exception-why-chains";
  readonly value: "optional";
};

export type UpgradeRefusals = readonly [UpgradeRefusal, ...UpgradeRefusal[]];

export type ClauseNameRefusal =
  | { readonly kind: "clause-without-check"; readonly clause: ClauseAddress }
  | {
      readonly kind: "check-on-several-clauses";
      readonly check: CheckAddressText;
      readonly mechanism: EngineId;
    };

export type ClauseNameRefusals = readonly [ClauseNameRefusal, ...ClauseNameRefusal[]];
