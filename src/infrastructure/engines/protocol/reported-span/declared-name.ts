const UNICODE_ESCAPE = String.raw`\\u(?:\{[\da-fA-F]+\}|[\da-fA-F]{4})`;

const IDENTIFIER_NAME = new RegExp(
  String.raw`^#?((?:[\p{ID_Start}$_]|${UNICODE_ESCAPE})(?:[\p{ID_Continue}$\u200C\u200D]|${UNICODE_ESCAPE})*)`,
  "u",
);

const STRING_LITERAL = /^(["'])((?:\\[\s\S]|(?!\1)[^\\])*)\1/u;

const ESCAPED_TEXT_PART =
  /\\(?:u\{(?<point>[\da-fA-F]+)\}|u(?<unit>[\da-fA-F]{4})|x(?<byte>[\da-fA-F]{2})|(?:\r\n|[\n\r\u2028\u2029])|(?<single>[\s\S]))|(?<plain>[^\\]+)/gu;

const SINGLE_CHARACTER_ESCAPES: { readonly [Escaped in string]?: string } = {
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
  "0": "\0",
};

const mapEscapedPartToText = (part: { readonly [group: string]: string | undefined }): string => {
  const code = part["point"] ?? part["unit"] ?? part["byte"];
  if (code !== undefined) {
    return String.fromCodePoint(Number.parseInt(code, 16));
  }
  const single = part["single"];
  if (single !== undefined) {
    return SINGLE_CHARACTER_ESCAPES[single] ?? single;
  }
  return part["plain"] ?? "";
};

const mapEscapedTextToText = (escaped: string): string =>
  Array.from(escaped.matchAll(ESCAPED_TEXT_PART), (part) =>
    mapEscapedPartToText(part.groups ?? {}),
  ).join("");

export type DeclaredName =
  | { readonly kind: "name"; readonly name: string }
  | { readonly kind: "unread" };

export const mapSpanTextToDeclaredName = (spanText: string): DeclaredName => {
  const spelled = STRING_LITERAL.exec(spanText)?.[2] ?? IDENTIFIER_NAME.exec(spanText)?.[1];
  return spelled === undefined
    ? { kind: "unread" }
    : { kind: "name", name: mapEscapedTextToText(spelled) };
};
