import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";

export const createBrandedTextSchema = <
  Brand extends string,
  Form extends string = TextForm,
>(request: {
  readonly text: z.ZodType<string, string>;
  readonly isBranded: (text: string) => text is Brand;
  readonly form: NoInfer<Form>;
}) =>
  request.text.transform((text, context): Brand => {
    if (request.isBranded(text)) {
      return text;
    }
    context.addIssue({ code: "invalid_format", format: request.form, input: text });
    return z.NEVER;
  });
