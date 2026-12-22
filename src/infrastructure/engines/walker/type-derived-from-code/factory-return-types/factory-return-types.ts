import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const RETURN_TYPE_TYPEOF = /\bReturnType\s*<\s*typeof\b/;

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (sourceEligibility({ file }) === "excluded") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "code-lines",
            mapCodeLinesToHits: ({ codeLines }) =>
              codeLines.flatMap((line, index) => {
                if (!RETURN_TYPE_TYPEOF.test(line.code)) return [];
                const snippet = compactSourceSnippetOf(line.source.trim());
                return bindings.map((binding) => ({
                  check: binding.address,
                  anchor: { line: index + 1, column: 0 },
                  snippet,
                }));
              }),
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
