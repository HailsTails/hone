import { z } from "zod";

import type { Anchor } from "../../../../domain/finding/anchor.ts";
import type { RunnerOutcome } from "../../../../domain/runner/runner-failure.ts";
import { pieceHitSchema } from "../../protocol/checks/check-wire.ts";
import { createPieceResultSchema } from "./piece-result-schema.ts";
import type { PieceHit, WalkerFile } from "./pieces/walker-piece.ts";
import { mapPieceToRoot, type PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import type { SyntaxTree } from "./toolchain/typescript-parse.ts";
import {
  createOldNamesFailures,
  createPieceInvalidFailure,
  createPieceThrewFailure,
  readPieceAnswer,
} from "./walker-piece-failure.ts";

const pieceHitsSchema = z.array(pieceHitSchema);

export type PieceCall = (argument: unknown) => unknown;

const callSchema = z.function({ input: [z.unknown()], output: z.unknown() });
const fileCheckSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("skipped") }),
  z.object({ kind: z.literal("complete"), hits: pieceHitsSchema }),
  z.object({ kind: z.literal("syntax"), createObservers: callSchema }),
  z.object({ kind: z.literal("code-lines"), mapCodeLinesToHits: callSchema }),
  z.object({ kind: z.literal("typed"), mapTypesToHits: callSchema }),
]);
const filePreparationSchema = createPieceResultSchema({ value: fileCheckSchema });
type LoadedFileCheck = z.infer<typeof fileCheckSchema>;

export type FilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly check: LoadedFileCheck;
};

export type ApplicableFilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly check: Exclude<LoadedFileCheck, { readonly kind: "skipped" }>;
};

const fileCheckMembersSchema = z.object({ value: z.unknown() });

export const createPieceFileCheck = (request: {
  readonly file: WalkerFile;
  readonly piece: PreparedWalkerPiece;
}): RunnerOutcome<FilePiece> => {
  try {
    const returned = request.piece.check.createFileCheck(request.file);
    const pieceRoot = mapPieceToRoot(request.piece);
    const members = fileCheckMembersSchema.safeParse(returned);
    const [onOldNames] = createOldNamesFailures({
      pieceRoot,
      members: members.success ? members.data.value : undefined,
      contract: "file-check",
    });
    if (onOldNames !== undefined) return onOldNames;
    const answer = readPieceAnswer({
      pieceRoot,
      contract: "file-check",
      schema: filePreparationSchema,
      answer: returned,
    });
    if (answer.outcome === "failed") return answer;
    if (answer.value.outcome === "failed") return answer.value;
    return { outcome: "ok", value: { piece: request.piece, check: answer.value.value } };
  } catch (thrown) {
    return createPieceThrewFailure({ pieceRoot: mapPieceToRoot(request.piece), thrown });
  }
};

export const createTreeAnchor = (request: {
  readonly tree: SyntaxTree;
  readonly position: number;
}): Anchor => {
  const position = Math.min(Math.max(request.position, 0), request.tree.text.length);
  const location = request.tree.getLineAndCharacterOfPosition(position);
  return { line: location.line + 1, column: location.character };
};

const createAttributedHits = (request: {
  readonly piece: PreparedWalkerPiece;
  readonly hits: readonly PieceHit[];
}): RunnerOutcome<readonly PieceHit[]> => {
  const outside = request.hits.find(
    (hit) => !request.piece.bindings.some((binding) => hit.check === binding.address),
  );
  return outside === undefined
    ? { outcome: "ok", value: request.hits }
    : createPieceInvalidFailure({
        pieceRoot: mapPieceToRoot(request.piece),
        fault: { kind: "hit-outside-bindings", check: outside.check },
      });
};

export const runPieceForHits = (request: {
  readonly piece: PreparedWalkerPiece;
  readonly run: () => unknown;
}): RunnerOutcome<readonly PieceHit[]> => {
  const { piece } = request;
  const pieceRoot = mapPieceToRoot(piece);
  try {
    const answer = readPieceAnswer({
      pieceRoot,
      contract: "hits",
      schema: pieceHitsSchema,
      answer: request.run(),
    });
    return answer.outcome === "failed"
      ? answer
      : createAttributedHits({ piece, hits: answer.value });
  } catch (thrown) {
    return createPieceThrewFailure({ pieceRoot, thrown });
  }
};
