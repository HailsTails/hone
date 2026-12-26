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

const FIRST_EDITION_HEADERS: readonly RegExp[] = [
  /\bfor\s*(?:await\s*)?\(\s*(?:const|let|var)?[^;()]*\bof\b/,
  /\bfor\s*\([^)]*;[^)]*;[^)]*\)/,
  /\bwhile\s*\(/,
];

const KEY_LOOP_HEADER =
  /\bfor\s*\(\s*(?:(?:const|let|var)\s+)?(?:[\w$.]+|\[[^[\]]*\]|\{[^{}]*\})\s+in\b/;

const KEY_LOOP_EDITION: WrittenEdition = "2";

type LoopReader = { readonly check: CheckBinding["address"]; readonly headers: readonly RegExp[] };

const createLoopReader = (binding: CheckBinding): LoopReader => ({
  check: binding.address,
  headers:
    mapEditionToReach({ edition: binding.edition, introducedIn: KEY_LOOP_EDITION }) === "reached"
      ? [...FIRST_EDITION_HEADERS, KEY_LOOP_HEADER]
      : FIRST_EDITION_HEADERS,
});

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => {
    const readers = bindings.map(createLoopReader);
    return {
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
                  return readers.flatMap((reader) =>
                    reader.headers
                      .filter((header) => header.test(line.code))
                      .map(() => ({
                        check: reader.check,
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
    };
  },
};
