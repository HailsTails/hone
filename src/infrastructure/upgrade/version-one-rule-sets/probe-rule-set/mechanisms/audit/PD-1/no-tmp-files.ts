import type { WalkerPiece } from "../../../../../../engines/walker/runner/pieces/walker-piece.ts";

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => ({
        outcome: "ok",
        value: {
          kind: "complete",
          hits: file.endsWith(".tmp.ts")
            ? bindings.map((binding) => ({
                check: binding.address,
                anchor: { line: 1, column: 0 },
                snippet: file,
              }))
            : [],
        },
      }),
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
