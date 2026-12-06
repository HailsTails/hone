import { z } from "zod";

export const brandedTextSchema = <Brand extends string>(request: {
  readonly text: z.ZodType<string, string>;
  readonly isBranded: (text: string) => text is Brand;
  readonly refusal: string;
}) =>
  request.text.transform((text, context): Brand => {
    if (request.isBranded(text)) {
      return text;
    }
    context.addIssue({ code: "custom", message: request.refusal });
    return z.NEVER;
  });
