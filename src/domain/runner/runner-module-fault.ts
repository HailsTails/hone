import type { FieldRefused } from "../json-values/field-refused.ts";

export type ModuleUnloadable = {
  readonly kind: "module-unloadable";
  readonly path: string;
  readonly detail: string;
};

export type RunnerModuleFault =
  | ModuleUnloadable
  | { readonly kind: "module-refused"; readonly fields: readonly FieldRefused[] };
