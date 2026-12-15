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

const NON_SPACE = /\S/g;

const createLiteralKinds = (request: { readonly syntaxApi: SyntaxApi }): LiteralKinds => {
  const { syntaxApi } = request;
  return new Map([
    [syntaxApi.SyntaxKind.StringLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.JsxText, { open: 0, close: 0 }],
    [syntaxApi.SyntaxKind.NoSubstitutionTemplateLiteral, { open: 1, close: 1 }],
    [syntaxApi.SyntaxKind.TemplateHead, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateMiddle, { open: 1, close: 2 }],
    [syntaxApi.SyntaxKind.TemplateTail, { open: 1, close: 1 }],
  ]);
};

const mapTokenToDelimiters = (
  request: WalkContext & { readonly token: SyntaxNode },
): LiteralDelimiters | undefined => {
  if (request.token.kind !== request.syntaxApi.SyntaxKind.RegularExpressionLiteral)
    return request.literalKinds.get(request.token.kind);
  const text = request.token.getText(request.tree);
  return { open: 1, close: text.length - text.lastIndexOf("/") };
};

const mapNodeToLeaves = (
  request: WalkContext & { readonly node: SyntaxNode },
): readonly SyntaxNode[] => {
  const { node, tree, syntaxApi } = request;
  if (
    node.kind >= syntaxApi.SyntaxKind.FirstJSDocNode &&
    node.kind <= syntaxApi.SyntaxKind.LastJSDocNode
  )
    return [];
  const children = node.getChildren(tree);
  return children.length === 0
    ? [node]
    : children.flatMap((child) => mapNodeToLeaves({ ...request, node: child }));
};

const createGapSpans = (request: {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}): readonly TextSpan[] =>
  request.text.slice(request.start, request.end).search(NON_SPACE) === -1
    ? []
    : [{ start: request.start, end: request.end }];

const createBlankSpans = (context: WalkContext): readonly TextSpan[] => {
  const { tree } = context;
  const text = tree.text;
  const leaves = mapNodeToLeaves({ ...context, node: tree });
  const tokenSpans = leaves.flatMap((token, index) => {
    const start = token.getStart(tree);
    const delimiters = mapTokenToDelimiters({ ...context, token });
    return [
      ...createGapSpans({ text, start: leaves[index - 1]?.end ?? 0, end: start }),
      ...(delimiters === undefined
        ? []
        : [{ start: start + delimiters.open, end: token.end - delimiters.close }]),
    ];
  });
  return [
    ...tokenSpans,
    ...createGapSpans({ text, start: leaves.at(-1)?.end ?? 0, end: text.length }),
  ];
};

const mapTextToBlank = (text: string): string => text.replace(NON_SPACE, " ");

const createCodeText = (request: {
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
}): string => {
  const text = request.sourceFile.text;
  const spans = createBlankSpans({
    tree: request.sourceFile,
    syntaxApi: request.syntaxApi,
    literalKinds: createLiteralKinds({ syntaxApi: request.syntaxApi }),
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
