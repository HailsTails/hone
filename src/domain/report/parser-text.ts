export type ParserText<Parser extends "json" | "regular-expression"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
