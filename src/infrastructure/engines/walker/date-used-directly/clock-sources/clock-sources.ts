import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import { editionReaches } from "../../../../../domain/rule-set/edition-reach.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const WHOLE_CLOCK_EDITION = editionOf("2");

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
  if (folderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const mapBindingToClockReads = (request: { readonly binding: CheckBinding }): readonly RegExp[] =>
  editionReaches({ edition: request.binding.edition, introducedIn: WHOLE_CLOCK_EDITION }) ===
  "reached"
    ? WHOLE_CLOCK_READS
    : FIRST_EDITION_CLOCK_READS;

const mapLineToHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly line: string;
  readonly index: number;
}): readonly PieceHit[] =>
  request.bindings
    .filter((binding) =>
      mapBindingToClockReads({ binding }).some((clockRead) => clockRead.test(request.line)),
    )
    .map((binding) => ({
      check: binding.address,
      anchor: { line: request.index + 1, column: 0 },
      snippet: request.line.trim(),
    }));

export const check: WalkerPiece = {
  prepare: ({ bindings }) => ({
    outcome: "ok",
    value: {
      prepareFile: ({ file, readText }) => {
        if (sourceEligibility({ file }) === "excluded")
          return { outcome: "ok", value: { kind: "skipped" } };
        const text = readText();
        if (text.outcome === "failed") return text;
        const hits = text.value
          .split("\n")
          .flatMap((line, index) => mapLineToHits({ bindings, line, index }));
        return { outcome: "ok", value: { kind: "complete", hits } };
      },
      finish: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
