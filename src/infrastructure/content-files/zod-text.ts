import { z } from "zod";

import type { ParserText } from "../../domain/report/parser-text.ts";

export const mapZodErrorToText = (request: { readonly error: z.ZodError }): ParserText<"zod"> => ({
  kind: "parser-text",
  parser: "zod",
  text: z.prettifyError(request.error),
});
