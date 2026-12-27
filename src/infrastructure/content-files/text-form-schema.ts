import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";

export const createReadTextSchema = <Read, Form extends string = TextForm>(request: {
  readonly form: NoInfer<Form>;
  readonly readText: (text: string) => Read | undefined;
}) =>
  z.string().transform((text, context): Read => {
    const read = request.readText(text);
    if (read !== undefined) {
      return read;
    }
    context.addIssue({ code: "invalid_format", format: request.form, input: text });
    return z.NEVER;
  });
