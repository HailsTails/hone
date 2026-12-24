export const onOneLine = (request: { readonly text: string }): string =>
  request.text.replaceAll("\n", "\\n").replaceAll("\r", "\\r");

const ESCAPED_BYTE = /([\uDC80-\uDCFF])/u;

const ESCAPED_BYTE_BASE = 0xdc00;

const INVISIBLE_CONTROL = /[\u007F-\u009F\u202A-\u202E\u2066-\u2069]/gu;

const mapControlToEscape = (control: string): string =>
  `\\u${control.charCodeAt(0).toString(16).padStart(4, "0")}`;

const mapPartToQuoted = (part: string, index: number): string =>
  index % 2 === 1
    ? `\\x${(part.charCodeAt(0) - ESCAPED_BYTE_BASE).toString(16)}`
    : JSON.stringify(part).slice(1, -1).replaceAll(INVISIBLE_CONTROL, mapControlToEscape);

export const quoted = (request: { readonly text: string }): string =>
  onOneLine({ text: `"${request.text.split(ESCAPED_BYTE).map(mapPartToQuoted).join("")}"` });

export const counted = (request: { readonly count: number; readonly noun: string }): string =>
  request.count === 1 ? `1 ${request.noun}` : `${request.count} ${request.noun}s`;
