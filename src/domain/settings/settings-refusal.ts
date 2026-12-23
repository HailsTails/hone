import type { CheckChoiceRefusal } from "./check-choices.ts";
import type { SettingsFileFailure } from "./settings-file-failure.ts";

export type LandingRevisionRequired = { readonly kind: "landing-revision-required" };

export type SettingsRefusal = CheckChoiceRefusal | LandingRevisionRequired | SettingsFileFailure;
