import { createCodeLines } from "../../runner/pieces/code-text.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (folderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const RETURN_TYPE_TYPEOF = /\bReturnType\s*<\s*typeof\b/;

export const check: WalkerPiece = {
  prepare: ({ bindings, syntaxApi }) => ({
    outcome: "ok",
    value: {
      prepareFile: ({ file }) => {
        if (sourceEligibility({ file }) === "excluded") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            begin: ({ sourceFile }) => ({
              finish: () =>
                createCodeLines({ sourceFile, syntaxApi }).flatMap((line, index) => {
                  if (!RETURN_TYPE_TYPEOF.test(line.code)) return [];
                  const snippet = compactSourceSnippetOf(line.source.trim());
                  return bindings.map((binding) => ({
                    check: binding.address,
                    anchor: { line: index + 1, column: 0 },
                    snippet,
                  }));
                }),
            }),
          },
        };
      },
      finish: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
