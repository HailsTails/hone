import { z } from "zod";

import type { ParserText } from "../../../../domain/report/parser-text.ts";
import type { UnconvertedText } from "../../../../domain/report/unconverted-text.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

export const parserTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("json"),
  text: z.string(),
});

export const unconvertedTextSchema = z.strictObject({
  kind: z.literal("unconverted"),
  text: z.string(),
});

export const isParserTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof parserTextSchema>>,
  ParserText<"json">
> = true;

export const isUnconvertedTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof unconvertedTextSchema>>,
  UnconvertedText
> = true;
