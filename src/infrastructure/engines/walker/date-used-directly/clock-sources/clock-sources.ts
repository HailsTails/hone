import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const WHOLE_CLOCK_EDITION: WrittenEdition = "2";

const FIRST_EDITION_CLOCK_READS: readonly RegExp[] = [/\bDate\.now\(\)/, /\bnew\x20Date\b/];

const WHOLE_CLOCK_READS: readonly RegExp[] = [
  /\bDate\.now\(\)/,
  /\bnew\x20Date\b(?!\s*\(\s*[^\s)])/,
  /\bperformance\.now\(\)/,
  /\bprocess\.hrtime\b/,
  /(?<![\w$.])set(?:Timeout|Interval|Immediate)\b(?!\??:)/,
];

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const mapBindingToClockReads = (request: { readonly binding: CheckBinding }): readonly RegExp[] =>
  mapEditionToReach({ edition: request.binding.edition, introducedIn: WHOLE_CLOCK_EDITION }) ===
  "reached"
    ? WHOLE_CLOCK_READS
    : FIRST_EDITION_CLOCK_READS;

type ClockReader = { readonly check: CheckBinding["address"]; readonly reads: readonly RegExp[] };

const mapLineToHits = (request: {
  readonly readers: readonly ClockReader[];
  readonly line: CodeLine;
  readonly index: number;
}): readonly PieceHit[] =>
  request.readers
    .filter(({ reads }) => reads.some((clockRead) => clockRead.test(request.line.code)))
    .map(({ check }) => ({
      check,
      anchor: { line: request.index + 1, column: 0 },
      snippet: request.line.source.trim(),
    }));

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => {
    const readers = bindings.map((binding): ClockReader => ({
      check: binding.address,
      reads: mapBindingToClockReads({ binding }),
    }));
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (sourceEligibility({ file }) === "excluded")
            return { outcome: "ok", value: { kind: "skipped" } };
          return {
            outcome: "ok",
            value: {
              kind: "code-lines",
              mapCodeLinesToHits: ({ codeLines }) =>
                codeLines.flatMap((line, index) => mapLineToHits({ readers, line, index })),
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
