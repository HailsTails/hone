import { createCodeLines } from "../../runner/pieces/code-text.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (folderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const SWITCH_OPEN = /\bswitch\s*\(/g;
const CLOSING_BRACE = /\}/g;
const DEFAULT_ARM = /(^|[^.\w])default\s*:/;

type SwitchState = {
  readonly depth: number;
  readonly hits: readonly PieceHit[];
};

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
                createCodeLines({ sourceFile, syntaxApi }).reduce<SwitchState>(
                  (state, line, index) => {
                    const opens = (line.code.match(SWITCH_OPEN) ?? []).length;
                    const closes = (line.code.match(CLOSING_BRACE) ?? []).length;
                    const snippet = compactSourceSnippetOf(line.source.trim());
                    const hits =
                      state.depth + opens > 0 && DEFAULT_ARM.test(line.code)
                        ? bindings.map((binding) => ({
                            check: binding.address,
                            anchor: { line: index + 1, column: 0 },
                            snippet,
                          }))
                        : [];
                    return {
                      depth: Math.max(0, state.depth + opens - closes),
                      hits: [...state.hits, ...hits],
                    };
                  },
                  { depth: 0, hits: [] },
                ).hits,
            }),
          },
        };
      },
      finish: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
