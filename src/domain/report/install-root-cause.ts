export type InstallRootCause =
  | { readonly kind: "entry-unresolved"; readonly detail: string }
  | { readonly kind: "root-not-absolute"; readonly foldersAbove: number };
