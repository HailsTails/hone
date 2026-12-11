import { typeScriptSourceEligibility } from "./source-scope.ts";
import { sourceSnippetOf } from "./source-snippet.ts";
import type { PieceHit, WalkerPiece } from "./walker-piece.ts";

export const throwStatementCheck = (): WalkerPiece => ({
  createCheck: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (typeScriptSourceEligibility({ file }) === "skipped") {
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
