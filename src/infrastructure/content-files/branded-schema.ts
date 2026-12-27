import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import type { Branded } from "../../domain/repository/branded.ts";

export const createBrandedTextSchema = <Brand extends Branded<string, string>>(request: {
  readonly text: z.ZodType<string, string>;
  readonly isBranded: (text: string) => text is Brand;
  readonly form: TextForm;
}) =>
  request.text.transform((text, context): Brand => {
    if (request.isBranded(text)) {
      return text;
    }
    context.addIssue({ code: "invalid_format", format: request.form, input: text });
    return z.NEVER;
  });
