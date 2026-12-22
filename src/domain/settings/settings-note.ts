import type { ConventionKey } from "./conventions.ts";

export type UnreadConventionKey = Exclude<ConventionKey, "testFiles" | "fixtures">;

export type SettingsNote =
  | { readonly kind: "declared-not-read"; readonly key: UnreadConventionKey }
  | { readonly kind: "unmatched-fixture"; readonly name: string };
