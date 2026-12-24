const ESCAPED_BYTE_BASE = 0xdc00;

const ESCAPED_BYTE = /([\uDC80-\uDCFF])/u;

export const createEscapedByte = (request: { readonly byte: number }): string =>
  String.fromCharCode(ESCAPED_BYTE_BASE + request.byte);

export const mapEscapedByteToByte = (request: { readonly escaped: string }): number =>
  request.escaped.charCodeAt(0) - ESCAPED_BYTE_BASE;

export const splitEscapedBytes = (request: { readonly text: string }): readonly string[] =>
  request.text.split(ESCAPED_BYTE);
