export type ParserText<Parser extends "json" | "git" | "node" | "zod"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
