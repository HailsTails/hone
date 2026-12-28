import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { UnmatchedFixture } from "../repository/fixture-files.ts";
import type { CasingReach } from "./casing.ts";
import type { ConventionKey, EarlierFormKey } from "./conventions.ts";

export type UnreadConventionKey = Exclude<ConventionKey, "testFiles" | "fixtures" | "vendored">;

export type SettingsNote =
  | { readonly kind: "declared-not-read"; readonly key: UnreadConventionKey }
  | { readonly kind: "earlier-form"; readonly key: EarlierFormKey }
  | { readonly kind: "casing-not-read"; readonly reach: CasingReach }
  | { readonly kind: "invalid-confined-package"; readonly name: string }
  | ({ readonly kind: "unmatched-fixture" } & UnmatchedFixture)
  | {
      readonly kind: "form-without-a-fix";
      readonly check: CheckAddressText;
      readonly form: string;
    }
  | {
      readonly kind: "example-form-undeclared";
      readonly recipe: string;
      readonly example: string;
      readonly check: CheckAddressText;
      readonly form: string;
    };
