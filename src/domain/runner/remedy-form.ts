import type { Remedy } from "./runner-result-types.ts";

export const UNRESOLVED_REFERENCE_FORM = "unresolved-reference";

export const mapRemedyToForm = (remedy: Remedy): string =>
  "unresolved" in remedy ? UNRESOLVED_REFERENCE_FORM : remedy.form;
