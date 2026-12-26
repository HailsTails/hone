import { z } from "zod";

import { failureDetailOf } from "../../../../domain/failure-detail.ts";
import type { Anchor } from "../../../../domain/finding/anchor.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { checkHitSchema } from "../../protocol/checks/check-wire.ts";
import { runnerResultSchema } from "../../protocol/runner-module/runner-result-schema.ts";
import type { PieceHit, WalkerFile } from "./pieces/walker-piece.ts";
import { mapPieceToRoot, type PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import type { SyntaxTree } from "./toolchain/typescript-parse.ts";
import { createOldNamesFailures, createPieceInvalidFailure } from "./walker-piece-failure.ts";

type Outcome<Value> = Result<Value, RunnerFailure>;

const pieceHitsSchema = z.array(checkHitSchema.unwrap().omit({ file: true }).readonly());

export type PieceCall = (argument: unknown) => unknown;

const callSchema = z.function({ input: [z.unknown()], output: z.unknown() });
const fileCheckSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("skipped") }),
  z.object({ kind: z.literal("complete"), hits: pieceHitsSchema }),
  z.object({ kind: z.literal("syntax"), createObservers: callSchema }),
  z.object({ kind: z.literal("code-lines"), mapCodeLinesToHits: callSchema }),
  z.object({ kind: z.literal("typed"), mapTypesToHits: callSchema }),
]);
const filePreparationSchema = runnerResultSchema({ value: fileCheckSchema });
type LoadedFileCheck = z.infer<typeof fileCheckSchema>;

export type FilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly check: LoadedFileCheck;
};

const fileCheckMembersSchema = z.object({ value: z.unknown() });

export const createPieceFileCheck = (request: {
  readonly file: WalkerFile;
  readonly piece: PreparedWalkerPiece;
}): Outcome<FilePiece> => {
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
    const parsed = filePreparationSchema.safeParse(returned);
    if (!parsed.success)
      return createPieceInvalidFailure({ pieceRoot, detail: parsed.error.message });
    if (parsed.data.outcome === "failed") return parsed.data;
    return { outcome: "ok", value: { piece: request.piece, check: parsed.data.value } };
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(request.piece),
      detail: failureDetailOf({ thrown }),
    });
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
}): Outcome<readonly PieceHit[]> => {
  if (
    request.hits.some(
      (hit) => !request.piece.bindings.some((binding) => hit.check === binding.address),
    )
  ) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(request.piece),
      detail: "the piece emitted a hit for a binding outside its selected bindings",
    });
  }
  return { outcome: "ok", value: request.hits };
};

export const runPieceForHits = (request: {
  readonly piece: PreparedWalkerPiece;
  readonly run: () => unknown;
}): Outcome<readonly PieceHit[]> => {
  const { piece } = request;
  try {
    const parsed = pieceHitsSchema.safeParse(request.run());
    return parsed.success
      ? createAttributedHits({ piece, hits: parsed.data })
      : createPieceInvalidFailure({
          pieceRoot: mapPieceToRoot(piece),
          detail: parsed.error.message,
        });
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(piece),
      detail: failureDetailOf({ thrown }),
    });
  }
};
