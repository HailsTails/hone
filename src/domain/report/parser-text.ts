export type ParserText<Parser extends "json" | "git"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
