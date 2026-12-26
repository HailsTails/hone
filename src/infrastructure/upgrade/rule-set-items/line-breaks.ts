import { LINE_BREAK } from "../../../domain/line-break.ts";
export type LineBreak = "\n" | "\r\n";

export type BrokenText = { readonly text: string; readonly lineBreak: LineBreak };

export const mapFileTextToBroken = (request: { readonly fileText: string }): BrokenText => ({
  text: request.fileText.replaceAll("\r\n", "\n"),
  lineBreak: LINE_BREAK.exec(request.fileText)?.[0] === "\r\n" ? "\r\n" : "\n",
});

export const mapBrokenToFileText = (request: BrokenText): string =>
  request.text.replaceAll("\n", request.lineBreak);
