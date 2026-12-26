import type { Result } from "../result.ts";
import type { CheckForm } from "./symptom-catalogue.ts";

export type CheckFormsFault =
  | { readonly kind: "form-without-a-fix"; readonly form: string }
  | { readonly kind: "fix-for-an-undeclared-form"; readonly form: string };

export const createCheckForms = (request: {
  readonly forms: readonly string[];
  readonly fixes: { readonly [form: string]: string };
}): Result<readonly CheckForm[], readonly CheckFormsFault[]> => {
  const fixes = new Map(Object.entries(request.fixes));
  const held = request.forms.map((name): Result<CheckForm, CheckFormsFault> => {
    const fix = fixes.get(name);
    return fix === undefined
      ? { outcome: "failed", error: { kind: "form-without-a-fix", form: name } }
      : { outcome: "ok", value: { name, fix } };
  });
  const faults = [
    ...held.flatMap((form) => (form.outcome === "failed" ? [form.error] : [])),
    ...[...fixes.keys()]
      .filter((form) => !request.forms.includes(form))
      .map((form): CheckFormsFault => ({ kind: "fix-for-an-undeclared-form", form })),
  ];
  return faults.length > 0
    ? { outcome: "failed", error: faults }
    : { outcome: "ok", value: held.flatMap((form) => (form.outcome === "ok" ? [form.value] : [])) };
};
