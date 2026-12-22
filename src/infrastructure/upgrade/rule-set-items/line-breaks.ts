export type LineBreak = "\n" | "\r\n";

export type BrokenText = { readonly text: string; readonly lineBreak: LineBreak };

const FIRST_LINE_BREAK = /\r?\n/;

export const mapFileTextToBroken = (request: { readonly fileText: string }): BrokenText => ({
  text: request.fileText.replaceAll("\r\n", "\n"),
  lineBreak: FIRST_LINE_BREAK.exec(request.fileText)?.[0] === "\r\n" ? "\r\n" : "\n",
});

export const mapBrokenToFileText = (request: BrokenText): string =>
  request.text.replaceAll("\n", request.lineBreak);
