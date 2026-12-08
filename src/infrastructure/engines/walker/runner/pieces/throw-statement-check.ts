import { typeScriptSourceKindOf } from "./source-scope.ts";
import { sourceSnippetOf } from "./source-snippet.ts";
import type { PieceHit, WalkerPiece } from "./walker-piece.ts";

export const throwStatementCheck = (scope: "production" | "test"): WalkerPiece => ({
  createCheck: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (typeScriptSourceKindOf({ file, testFiles: repository.testFiles }) !== scope) {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hits: PieceHit[] = [];
              return {
                readNode: ({ node }) => {
                  if (!syntaxApi.isThrowStatement(node)) return;
                  const anchor = createAnchor({ position: node.getStart(sourceFile) });
                  const snippet = sourceSnippetOf(node.getText(sourceFile));
                  hits.push(
                    ...bindings.map(({ address }) => ({ check: address, anchor, snippet })),
                  );
                },
                readHits: () => hits,
              };
            },
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
});
