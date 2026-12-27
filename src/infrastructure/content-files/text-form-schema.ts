import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";

export const createReadTextSchema = <Read>(request: {
  readonly form: TextForm;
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
