export type ParserText<
  Parser extends "eslint" | "git" | "json" | "node" | "regular-expression" | "zod",
> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
