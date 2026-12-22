export type PushRefusal =
  | { readonly kind: "pushed-refs-unreadable" }
  | { readonly kind: "pushed-ref-not-checked-out"; readonly ref: string }
  | { readonly kind: "tracked-file-assumed-unchanged"; readonly file: string }
  | { readonly kind: "tracked-file-skipped"; readonly file: string }
  | { readonly kind: "tracked-files-changed" };
