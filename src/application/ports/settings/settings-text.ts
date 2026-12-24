import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";

export type SettingsTextFailure = Extract<
  LoadFailure,
  { readonly kind: "file-unreadable" } | { readonly kind: "file-unwritable" }
>;

export type SettingsFileWrite =
  | { readonly written: "written" }
  | { readonly written: "failed"; readonly failure: SettingsTextFailure };

export type SettingsText = {
  readonly read: () => Result<string, SettingsTextFailure>;
  readonly write: (request: { readonly text: string }) => Result<void, SettingsTextFailure>;
};
