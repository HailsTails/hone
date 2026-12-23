import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import type { PieceOnOldNames, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { mapMembersToRenamed, type WalkerContractMember } from "./walker-contract-renames.ts";

type FailedPiece = { readonly outcome: "failed"; readonly error: RunnerFailure };

export const createPieceInvalidFailure = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): FailedPiece => ({
  outcome: "failed",
  error: {
    kind: "piece-invalid",
    pieceRoot: request.pieceRoot,
    detail: { kind: "unconverted", text: request.detail },
  },
});

export const mapPieceFailureToRunnerFailure = (failure: PieceFailure): RunnerFailure =>
  failure.kind === "piece-invalid"
    ? { ...failure, detail: { kind: "piece-text", text: failure.detail } }
    : failure;

export const createPiecesOnOldNamesFailure = (request: {
  readonly pieces: readonly PieceOnOldNames[];
}): FailedPiece => ({
  outcome: "failed",
  error: {
    kind: "pieces-on-old-names",
    pieces: [...new Set(request.pieces.map(({ pieceRoot }) => pieceRoot))].map((pieceRoot) => ({
      pieceRoot,
      renamed: [
        ...new Map(
          request.pieces
            .filter((piece) => piece.pieceRoot === pieceRoot)
            .flatMap(({ renamed }) => renamed)
            .map((member) => [`${member.old}:${member.current}`, member]),
        ).values(),
      ],
    })),
  },
});

export const createOldNamesFailures = (request: {
  readonly pieceRoot: string;
  readonly members: unknown;
  readonly contract: WalkerContractMember;
}): readonly FailedPiece[] => {
  const renamed = mapMembersToRenamed(request);
  return renamed.length === 0
    ? []
    : [createPiecesOnOldNamesFailure({ pieces: [{ pieceRoot: request.pieceRoot, renamed }] })];
};
