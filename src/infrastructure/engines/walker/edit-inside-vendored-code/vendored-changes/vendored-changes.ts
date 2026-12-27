import { listVendoredEdits } from "../../../../../domain/repository/vendored-changes.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, readVendoredChanges }) => ({
    outcome: "ok",
    value: {
      createFileCheck: () => ({ outcome: "ok", value: { kind: "complete", hits: [] } }),
      readHits: () => {
        const edits =
          readVendoredChanges === undefined ? [] : listVendoredEdits(readVendoredChanges());
        return {
          outcome: "ok",
          value: edits.flatMap((file) =>
            bindings.map(({ address }) => ({
              check: address,
              file,
              anchor: { line: 1, column: 0 },
              snippet: file,
            })),
          ),
        };
      },
    },
  }),
};
