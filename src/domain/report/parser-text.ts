export type ParserText = {
  readonly kind: "parser-text";
  readonly parser: "json";
  readonly text: string;
};
