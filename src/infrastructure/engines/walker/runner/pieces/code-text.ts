import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../toolchain/typescript-parse.ts";

type TextSpan = { readonly start: number; readonly end: number };

type LiteralDelimiters = { readonly open: number; readonly close: number };

type LiteralKinds = ReadonlyMap<SyntaxNode["kind"], LiteralDelimiters>;

type WalkContext = {
  readonly tree: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
  readonly literalKinds: LiteralKinds;
};

export type CodeLine = { readonly source: string; readonly code: string };

const NON_SPACE = /\S/;

const createLiteralKinds = (syntaxApi: SyntaxApi): LiteralKinds =>
  new Map([
    [syntaxApi.SyntaxKind.StringLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.JsxText, { open: 0, close: 0 }],
    [syntaxApi.SyntaxKind.NoSubstitutionTemplateLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.TemplateHead, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateMiddle, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateTail, { open: 1, close: 1 }],
  ]);

const mapTokenToDelimiters = (
  request: WalkContext & { readonly token: SyntaxNode },
): LiteralDelimiters | undefined => {
  if (request.token.kind !== request.syntaxApi.SyntaxKind.RegularExpressionLiteral)
    return request.literalKinds.get(request.token.kind);
  const text = request.token.getText(request.tree);
  return { open: 1, close: text.length - text.lastIndexOf("/") };
};

const createBlankSpans = (context: WalkContext): readonly TextSpan[] => {
  const { tree, syntaxApi } = context;
  const text = tree.text;
  const spans: TextSpan[] = [];
  const reached = { end: 0 };
  const blankGapBefore = (start: number): void => {
    if (NON_SPACE.test(text.slice(reached.end, start)))
      spans.push({ start: reached.end, end: start });
  };
  const visit = (node: SyntaxNode): void => {
    if (
      node.kind >= syntaxApi.SyntaxKind.FirstJSDocNode &&
      node.kind <= syntaxApi.SyntaxKind.LastJSDocNode
    )
      return;
    const children = node.getChildren(tree);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    const start = node.getStart(tree);
    blankGapBefore(start);
    const delimiters = mapTokenToDelimiters({ ...context, token: node });
    if (delimiters !== undefined)
      spans.push({ start: start + delimiters.open, end: node.end - delimiters.close });
    reached.end = node.end;
  };
  visit(tree);
  blankGapBefore(text.length);
  return spans;
};

const mapTextToBlank = (text: string): string => text.replace(/\S/g, " ");

const createCodeText = (request: {
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
}): string => {
  const text = request.sourceFile.text;
  const spans = createBlankSpans({
    tree: request.sourceFile,
    syntaxApi: request.syntaxApi,
    literalKinds: createLiteralKinds(request.syntaxApi),
  });
  return [
    ...spans.flatMap((span, index) => [
      text.slice(spans[index - 1]?.end ?? 0, span.start),
      mapTextToBlank(text.slice(span.start, span.end)),
    ]),
    text.slice(spans.at(-1)?.end ?? 0),
  ].join("");
};

export const createCodeLines = (request: {
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
}): readonly CodeLine[] => {
  const text = request.sourceFile.text;
  const code = createCodeText(request);
  const lineBreaks = [...text.matchAll(/\r?\n/g)].map((lineBreak) => ({
    start: lineBreak.index,
    end: lineBreak.index + lineBreak[0].length,
  }));
  return [...lineBreaks, { start: text.length, end: text.length }].map((lineBreak, index) => {
    const start = lineBreaks[index - 1]?.end ?? 0;
    return {
      source: text.slice(start, lineBreak.start),
      code: code.slice(start, lineBreak.start),
    };
  });
};
