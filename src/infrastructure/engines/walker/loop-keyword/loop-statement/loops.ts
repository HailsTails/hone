import { createCodeLines } from "../../runner/pieces/code-text.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (folderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const FOR_OF = /\bfor\s*(?:await\s*)?\(\s*(?:const|let|var)?[^;()]*\bof\b/;
const COUNTED_FOR = /\bfor\s*\([^)]*;[^)]*;[^)]*\)/;
const WHILE_LOOP = /\bwhile\s*\(/;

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
                  const snippet = compactSourceSnippetOf(line.source.trim());
                  return [FOR_OF, COUNTED_FOR, WHILE_LOOP].flatMap((pattern) =>
                    pattern.test(line.code)
                      ? bindings.map((binding) => ({
                          check: binding.address,
                          anchor: { line: index + 1, column: 0 },
                          snippet,
                        }))
                      : [],
                  );
                }),
            }),
          },
        };
      },
      finish: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
