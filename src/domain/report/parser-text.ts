export type ParserText<Parser extends "regular-expression" | "typescript"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
