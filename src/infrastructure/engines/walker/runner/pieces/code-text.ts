import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../toolchain/typescript-parse.ts";

type CodeSpan = { readonly start: number; readonly end: number };

type LiteralDelimiters = { readonly open: number; readonly close: number };

type LiteralKinds = ReadonlyMap<SyntaxNode["kind"], LiteralDelimiters>;

type WalkContext = {
  readonly tree: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
  readonly literalKinds: LiteralKinds;
};

type TokenRequest = WalkContext & { readonly token: SyntaxNode };

const createLiteralKinds = (syntaxApi: SyntaxApi): LiteralKinds =>
  new Map([
    [syntaxApi.SyntaxKind.StringLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.NoSubstitutionTemplateLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.TemplateHead, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateMiddle, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateTail, { open: 1, close: 1 }],
  ]);

const mapTokenToDelimiters = (request: TokenRequest): LiteralDelimiters | undefined => {
  if (request.token.kind !== request.syntaxApi.SyntaxKind.RegularExpressionLiteral)
    return request.literalKinds.get(request.token.kind);
  const text = request.token.getText(request.tree);
  return { open: 1, close: text.length - text.lastIndexOf("/") };
};

const createTokenSpans = (request: TokenRequest): readonly CodeSpan[] => {
  const start = request.token.getStart(request.tree);
  const end = request.token.end;
  const delimiters = mapTokenToDelimiters(request);
  if (delimiters === undefined) return [{ start, end }];
  return [
    { start, end: start + delimiters.open },
    { start: end - delimiters.close, end },
  ];
};

const createCodeSpans = (
  request: WalkContext & { readonly node: SyntaxNode },
): readonly CodeSpan[] => {
  const { node, ...context } = request;
  const { tree, syntaxApi } = context;
  if (
    node.kind >= syntaxApi.SyntaxKind.FirstJSDocNode &&
    node.kind <= syntaxApi.SyntaxKind.LastJSDocNode
  )
    return [];
  const children = node.getChildren(tree);
  if (children.length === 0) return createTokenSpans({ ...context, token: node });
  return children.flatMap((child) => createCodeSpans({ ...context, node: child }));
};

const mapTextToBlank = (text: string): string => text.replace(/\S/g, " ");

export type CodeLine = { readonly source: string; readonly code: string };

const createCodeText = (request: {
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
}): string => {
  const text = request.sourceFile.text;
  const spans = createCodeSpans({
    node: request.sourceFile,
    tree: request.sourceFile,
    syntaxApi: request.syntaxApi,
    literalKinds: createLiteralKinds(request.syntaxApi),
  });
  const lastEnd = spans.at(-1)?.end ?? 0;
  return [
    ...spans.flatMap((span, index) => [
      mapTextToBlank(text.slice(spans[index - 1]?.end ?? 0, span.start)),
      text.slice(span.start, span.end),
    ]),
    mapTextToBlank(text.slice(lastEnd)),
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
