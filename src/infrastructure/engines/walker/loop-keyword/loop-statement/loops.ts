import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { compactSourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const FOR_OF = /\bfor\s*(?:await\s*)?\(\s*(?:const|let|var)?[^;()]*\bof\b/;
const COUNTED_FOR = /\bfor\s*\([^)]*;[^)]*;[^)]*\)/;
const WHILE_LOOP = /\bwhile\s*\(/;
const FOR_IN = /\bfor\s*\(\s*(?:const|let|var)?[^;()]*\bin\b/;

const KEY_LOOP_EDITION: WrittenEdition = "2";

const mapBindingToLoopHeaders = (request: { readonly binding: CheckBinding }): readonly RegExp[] =>
  mapEditionToReach({ edition: request.binding.edition, introducedIn: KEY_LOOP_EDITION }) ===
  "reached"
    ? [FOR_OF, COUNTED_FOR, WHILE_LOOP, FOR_IN]
    : [FOR_OF, COUNTED_FOR, WHILE_LOOP];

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
                const snippet = compactSourceSnippetOf(line.source.trim());
                return bindings.flatMap((binding) =>
                  mapBindingToLoopHeaders({ binding })
                    .filter((header) => header.test(line.code))
                    .map(() => ({
                      check: binding.address,
                      anchor: { line: index + 1, column: 0 },
                      snippet,
                    })),
                );
              }),
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
