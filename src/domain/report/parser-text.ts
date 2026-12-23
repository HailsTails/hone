export type ParserText = {
  readonly kind: "parser-text";
  readonly parser: "regular-expression";
  readonly text: string;
};
