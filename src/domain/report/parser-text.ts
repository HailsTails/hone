export type ParserText<Parser extends "git" | "json" | "regular-expression" | "typescript"> = {
  readonly kind: "parser-text";
  readonly parser: Parser;
  readonly text: string;
};
