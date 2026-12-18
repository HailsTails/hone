import type { CheckChoiceRefusal } from "./check-choices.ts";

export type LandingRevisionRequired = { readonly kind: "landing-revision-required" };

export type SettingsRefusal = CheckChoiceRefusal | LandingRevisionRequired;
