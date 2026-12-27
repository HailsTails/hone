import type { MalformedDetail } from "../report/malformed-detail.ts";

export type FileReadFailure =
  | { readonly kind: "file-unreadable"; readonly path: string; readonly detail: string }
  | { readonly kind: "file-malformed"; readonly path: string; readonly detail: MalformedDetail }
  | { readonly kind: "unsupported-version"; readonly path: string; readonly found: unknown }
  | { readonly kind: "item-facts-in-page"; readonly path: string };

export type ContentFileFailure =
  | FileReadFailure
  | { readonly kind: "file-unwritable"; readonly path: string; readonly detail: string }
  | { readonly kind: "symptom-catalogue-absent"; readonly path: string };
