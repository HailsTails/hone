import { sourceSnippetOf } from "./source-snippet.ts";
import type { PieceHit, WalkerPiece } from "./walker-piece.ts";

export const THROW_STATEMENT_PIECE: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: () => ({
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
                hits.push(...bindings.map(({ address }) => ({ check: address, anchor, snippet })));
              },
              readHits: () => hits,
            };
          },
        },
      }),
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
