import { z } from "zod";

import type { ParserText } from "../../../../domain/report/parser-text.ts";
import type { UnconvertedText } from "../../../../domain/report/unconverted-text.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

export const jsonTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("json"),
  text: z.string(),
});

export const nodeTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("node"),
  text: z.string(),
});

export const eslintTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("eslint"),
  text: z.string(),
});

export const linterTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.enum(["eslint", "oxlint"]),
  text: z.string(),
});

export const unconvertedTextSchema = z.strictObject({
  kind: z.literal("unconverted"),
  text: z.string(),
});

export const isJsonTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof jsonTextSchema>>,
  ParserText<"json">
> = true;

export const isNodeTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof nodeTextSchema>>,
  ParserText<"node">
> = true;

export const isEslintTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof eslintTextSchema>>,
  ParserText<"eslint">
> = true;

export const isLinterTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof linterTextSchema>>,
  ParserText<"eslint" | "oxlint">
> = true;

export const isUnconvertedTextSchemaEqual: Equal<
  DeepReadonly<z.output<typeof unconvertedTextSchema>>,
  UnconvertedText
> = true;
