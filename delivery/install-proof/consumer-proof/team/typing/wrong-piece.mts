import type { PieceHit, WalkerPiece } from "@hailstails/hone/walker";

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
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
                const position = node.getStart(sourceFile);
                hits.push(...bindings.map((binding) => ({ check: binding.address, anchor: createAnchor({ position }), snippet: position })));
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
