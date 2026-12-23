import { mapEditionToReach, isEdition, type PieceHit, type CheckBinding, type ReportedSpecifics, type WalkerPiece } from "@hailstails/hone/walker";

const SCRATCH_MARKER = ".scratch.";
const DRAFT_MARKER = ".draft.";
const DRAFT_EDITION = "2";
const NO_SPECIFICS: ReportedSpecifics = {};

const markersOf = (request: { readonly binding: CheckBinding }): readonly string[] =>
  isEdition(DRAFT_EDITION) && mapEditionToReach({ edition: request.binding.edition, introducedIn: DRAFT_EDITION }) === "reached"
    ? [SCRATCH_MARKER, DRAFT_MARKER]
    : [SCRATCH_MARKER];

const mapFileToScratchHits = (request: { readonly bindings: readonly CheckBinding[]; readonly file: string }): readonly PieceHit[] =>
  request.bindings
    .filter((binding) => markersOf({ binding }).some((marker) => request.file.includes(marker)))
    .map((binding) => ({ check: binding.address, anchor: { line: 1, column: 0 }, snippet: request.file, specifics: NO_SPECIFICS }));

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => ({ outcome: "ok", value: { kind: "complete", hits: mapFileToScratchHits({ bindings, file }) } }),
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
