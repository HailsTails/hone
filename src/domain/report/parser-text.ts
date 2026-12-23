export type ParserText<Parser extends "git" | "json" | "regular-expression"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
