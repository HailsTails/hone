import type { PieceOnOldNames, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { mapMembersToRenamed, type WalkerContractMember } from "./walker-contract-renames.ts";

type FailedPiece = { readonly outcome: "failed"; readonly error: RunnerFailure };

export const createPieceInvalidFailure = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): FailedPiece => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.detail },
});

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

export const createMemberFailure = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
  readonly members: unknown;
  readonly contract: WalkerContractMember;
}): FailedPiece => {
  const renamed = mapMembersToRenamed(request);
  return renamed.length === 0
    ? createPieceInvalidFailure(request)
    : createPiecesOnOldNamesFailure({ pieces: [{ pieceRoot: request.pieceRoot, renamed }] });
};
