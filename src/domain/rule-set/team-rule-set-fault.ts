export type TeamRuleSetFault =
  | { readonly kind: "name-refused"; readonly name: string }
  | { readonly kind: "root-outside-repository"; readonly name: string; readonly root: string }
  | { readonly kind: "root-unresolved"; readonly name: string; readonly root: string };
