import { mapEscapedByteToByte, splitEscapedBytes } from "../../domain/escaped-byte.ts";

export const onOneLine = (request: { readonly text: string }): string =>
  request.text.replaceAll("\n", "\\n").replaceAll("\r", "\\r");

const INVISIBLE_CONTROL =
  /[\u007F-\u009F\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu;

const mapControlToEscape = (control: string): string =>
  `\\u${control.charCodeAt(0).toString(16).padStart(4, "0")}`;

const mapPartToQuoted = (part: string, index: number): string =>
  index % 2 === 1
    ? `\\x${mapEscapedByteToByte({ escaped: part }).toString(16)}`
    : JSON.stringify(part).slice(1, -1).replaceAll(INVISIBLE_CONTROL, mapControlToEscape);

export const quoted = (request: { readonly text: string }): string =>
  onOneLine({
    text: `"${splitEscapedBytes({ text: request.text }).map(mapPartToQuoted).join("")}"`,
  });

export const counted = (request: { readonly count: number; readonly noun: string }): string =>
  request.count === 1 ? `1 ${request.noun}` : `${request.count} ${request.noun}s`;
