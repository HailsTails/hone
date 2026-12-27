import type { Result } from "../result.ts";
import type { CheckForm } from "./symptom-catalogue.ts";

export type CheckFormsFault =
  | { readonly kind: "form-without-a-fix"; readonly form: string }
  | { readonly kind: "fix-for-an-undeclared-form"; readonly form: string };

export type FormWithoutAFix = "refused" | "held";

export const createCheckForms = (request: {
  readonly forms: readonly string[];
  readonly fixes: { readonly [form: string]: string };
  readonly formWithoutAFix: FormWithoutAFix;
}): Result<readonly CheckForm[], readonly CheckFormsFault[]> => {
  const fixes = new Map(Object.entries(request.fixes));
  const forms = request.forms.map((name): CheckForm => {
    const fix = fixes.get(name);
    return fix === undefined ? { name, missing: "fix" } : { name, fix };
  });
  const faults = [
    ...(request.formWithoutAFix === "refused"
      ? forms.flatMap((form): readonly CheckFormsFault[] =>
          "missing" in form ? [{ kind: "form-without-a-fix", form: form.name }] : [],
        )
      : []),
    ...[...fixes.keys()]
      .filter((form) => !request.forms.includes(form))
      .map((form): CheckFormsFault => ({ kind: "fix-for-an-undeclared-form", form })),
  ];
  return faults.length > 0 ? { outcome: "failed", error: faults } : { outcome: "ok", value: forms };
};
