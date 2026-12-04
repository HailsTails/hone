import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

const WHITESPACE_RUN = /\s+/g;

export const mapTypeNodeToTargetText = (request: {
  readonly typeNode: SyntaxNode;
  readonly sourceFile: SyntaxTree;
  readonly syntaxApi: SyntaxApi;
}): string => {
  const { typeNode, sourceFile, syntaxApi } = request;
  return syntaxApi
    .createPrinter({ removeComments: true })
    .printNode(syntaxApi.EmitHint.Unspecified, typeNode, sourceFile)
    .replace(WHITESPACE_RUN, " ")
    .trim();
};
