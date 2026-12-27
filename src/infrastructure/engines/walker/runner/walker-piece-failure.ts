import type { z } from "zod";

import { failureDetailOf } from "../../../../domain/failure-detail.ts";
import type { Result } from "../../../../domain/result.ts";
import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import type { PieceFault } from "../../../../domain/runner/piece-fault.ts";
import type { PieceOnOldNames, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { WalkerContract } from "../../../../domain/runner/walker-piece-fault.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { mapMembersToRenamed, type WalkerContractMember } from "./walker-contract-renames.ts";

type FailedPiece = { readonly outcome: "failed"; readonly error: RunnerFailure };

export const createPieceInvalidFailure = (request: {
  readonly pieceRoot: string;
  readonly fault: PieceFault;
}): FailedPiece => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.fault },
});

export const createPieceThrewFailure = (request: {
  readonly pieceRoot: string;
  readonly thrown: unknown;
}): FailedPiece =>
  createPieceInvalidFailure({
    pieceRoot: request.pieceRoot,
    fault: { kind: "piece-text", text: failureDetailOf({ thrown: request.thrown }) },
  });

export const readPieceAnswer = <Schema extends z.ZodType>(request: {
  readonly pieceRoot: string;
  readonly contract: WalkerContract;
  readonly schema: Schema;
  readonly answer: unknown;
}): Result<z.output<Schema>, RunnerFailure> => {
  const read = readDocumentFields({ schema: request.schema, document: request.answer });
  return read.outcome === "ok"
    ? read
    : createPieceInvalidFailure({
        pieceRoot: request.pieceRoot,
        fault: { kind: "walker-answer-refused", contract: request.contract, fields: read.error },
      });
};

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
