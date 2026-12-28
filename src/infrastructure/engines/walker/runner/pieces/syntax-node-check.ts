import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../toolchain/typescript-parse.ts";
import { sourceSnippetOf } from "./source-snippet.ts";
import type { PieceHit, WalkerPiece } from "./walker-piece.ts";

export type SyntaxVisit = {
  readonly file: RepoPath;
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly sourceFile: SyntaxTree;
};

export const createSyntaxNodeCheck = (request: {
  readonly eligibility?: (request: {
    readonly file: RepoPath;
    readonly testFiles: TestFiles;
  }) => "eligible" | "skipped";
  readonly found: (
    visit: SyntaxVisit,
  ) => { readonly at: SyntaxNode; readonly snippet: string } | undefined;
}): WalkerPiece => ({
  createPreparedCheck: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) =>
        request.eligibility?.({ file, testFiles: repository.testFiles }) === "skipped" ||
        bindings.length === 0
          ? { outcome: "ok", value: { kind: "skipped" } }
          : {
              outcome: "ok",
              value: {
                kind: "syntax",
                createObservers: ({ sourceFile, createAnchor }) => {
                  const hits: PieceHit[] = [];
                  return {
                    readNode: ({ node }) => {
                      const sight = request.found({ file, syntaxApi, node, sourceFile });
                      if (sight === undefined) return;
                      const anchor = createAnchor({ position: sight.at.getStart(sourceFile) });
                      hits.push(
                        ...bindings.map(({ address }) => ({
                          check: address,
                          anchor,
                          snippet: sourceSnippetOf(sight.snippet),
                        })),
                      );
                    },
                    readHits: () => hits,
                  };
                },
              },
            },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
});
