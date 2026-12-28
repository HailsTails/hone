import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { createPreparedConfinement } from "../../runner/pieces/confinement.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { PerFileWalkerPiece } from "../../runner/pieces/walker-piece.ts";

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

export const check: PerFileWalkerPiece = {
  createPerFileCheck: ({ bindings }) => ({
    outcome: "ok",
    value: createPreparedConfinement({
      kind: "code-lines",
      sourceEligibility,
      parties: bindings.map((binding) => ({
        binding,
        patterns: mapBindingToClockReads({ binding }),
      })),
    }),
  }),
};
