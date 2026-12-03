import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";

export type SettingsTextFailure = Extract<
  LoadFailure,
  { readonly kind: "file-unreadable" } | { readonly kind: "file-unwritable" }
>;

export type SettingsText = {
  readonly read: (request: Record<string, never>) => Result<string, SettingsTextFailure>;
  readonly write: (request: { readonly text: string }) => Result<void, SettingsTextFailure>;
};
