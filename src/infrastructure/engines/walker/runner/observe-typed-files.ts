import { failureDetailOf } from "../../../../domain/failure-detail.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../domain/gathered-outcomes.ts";
import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckHit, CheckMeasurement } from "../../../../domain/runner/check-observations.ts";
import type { FilesWithoutTypes } from "../../../../domain/runner/checks-run-report.ts";
import { createToolFailure, type RunnerOutcome } from "../../../../domain/runner/runner-failure.ts";
import type { AssessingRun } from "../../../../domain/settings/assessment.ts";
import { createHitsInSourceOrder } from "./hit-order.ts";
import {
  createPieceFileCheck,
  createTreeAnchor,
  type PieceCall,
  runPieceForHits,
} from "./piece-file-check.ts";
import type { WalkerFile } from "./pieces/walker-piece.ts";
import { mapPieceToRoot, type PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import type {
  CoveredFiles,
  ReadTypeCoverage,
  TypeCoverage,
  TypeProgram,
} from "./toolchain/type-coverage.ts";
import { createPieceInvalidFailure } from "./walker-piece-failure.ts";

export type TypedObservations = {
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly withoutTypes: readonly FilesWithoutTypes[];
};

type TypedPair = {
  readonly file: RepoPath;
  readonly piece: PreparedWalkerPiece;
  readonly mapTypesToHits: PieceCall;
};

type FilePair =
  | { readonly kind: "typed"; readonly pair: TypedPair }
  | { readonly kind: "skipped"; readonly measurements: readonly CheckMeasurement[] };

const NOTHING_OBSERVED: TypedObservations = {
  hits: [],
  measured: [],
  inapplicable: [],
  withoutTypes: [],
};

const listMeasurements = (request: {
  readonly file: RepoPath;
  readonly piece: PreparedWalkerPiece;
}): readonly CheckMeasurement[] =>
  request.piece.bindings.map(({ address }: { readonly address: CheckAddressText }) => ({
    check: address,
    file: request.file,
  }));

const createFilePair = (request: {
  readonly file: WalkerFile;
  readonly piece: PreparedWalkerPiece;
}): RunnerOutcome<FilePair> => {
  const { piece } = request;
  const { file } = request.file;
  const prepared = createPieceFileCheck(request);
  if (prepared.outcome === "failed") return prepared;
  const { check } = prepared.value;
  if (check.kind === "skipped")
    return {
      outcome: "ok",
      value: { kind: "skipped", measurements: listMeasurements({ file, piece }) },
    };
  return check.kind === "typed"
    ? {
        outcome: "ok",
        value: { kind: "typed", pair: { file, piece, mapTypesToHits: check.mapTypesToHits } },
      }
    : createPieceInvalidFailure({
        pieceRoot: mapPieceToRoot(piece),
        fault: { kind: "untyped-answer-with-types", answered: check.kind },
      });
};

const readPairHits = (request: {
  readonly pair: TypedPair;
  readonly typeProgram: TypeProgram;
}): RunnerOutcome<readonly CheckHit[]> => {
  const { file, piece, mapTypesToHits } = request.pair;
  const { program, readTree } = request.typeProgram;
  const tree = readTree({ file });
  if (tree === undefined)
    return createToolFailure({ fault: { kind: "file-outside-program", file } });
  const hits = runPieceForHits({
    piece,
    run: () =>
      mapTypesToHits({
        program,
        sourceFile: tree,
        createAnchor: ({ position }: { readonly position: number }) =>
          createTreeAnchor({ tree, position }),
      }),
  });
  return hits.outcome === "failed"
    ? hits
    : { outcome: "ok", value: hits.value.map((hit) => ({ ...hit, file })) };
};

type ProgramRequest = {
  readonly bindings: readonly CheckBinding[];
  readonly pairs: ReadonlyMap<RepoPath, readonly TypedPair[]>;
  readonly covered: CoveredFiles;
};

const observeProgram = (request: ProgramRequest): RunnerOutcome<TypedObservations> => {
  const { bindings, pairs, covered } = request;
  const typeProgram = covered.createTypeProgram();
  if (typeProgram.outcome === "failed")
    return { outcome: "ok", value: { ...NOTHING_OBSERVED, withoutTypes: [typeProgram.error] } };
  const hits = gatheredOutcomes({
    outcomes: covered.files.map((file) => {
      const found = gatheredOutcomes({
        outcomes: (pairs.get(file) ?? []).map((pair) =>
          readPairHits({ pair, typeProgram: typeProgram.value }),
        ),
      });
      return found.outcome === "failed"
        ? found
        : {
            outcome: "ok" as const,
            value: createHitsInSourceOrder({ bindings, hits: found.value }),
          };
    }),
  });
  return hits.outcome === "failed"
    ? hits
    : {
        outcome: "ok",
        value: {
          ...NOTHING_OBSERVED,
          hits: hits.value,
          measured: covered.files.flatMap((file) =>
            (pairs.get(file) ?? []).flatMap(({ piece }) => listMeasurements({ file, piece })),
          ),
        },
      };
};

const readCoverage = (request: {
  readonly files: readonly RepoPath[];
  readonly readTypeCoverage: ReadTypeCoverage;
}): Outcome<TypeCoverage> => {
  try {
    return { outcome: "ok", value: request.readTypeCoverage({ files: request.files }) };
  } catch (thrown) {
    return createToolFailure({
      fault: { kind: "parser-text", parser: "typescript", text: failureDetailOf({ thrown }) },
    });
  }
};

const observePairs = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly pairs: ReadonlyMap<RepoPath, readonly TypedPair[]>;
  readonly readTypeCoverage: ReadTypeCoverage;
}): RunnerOutcome<readonly TypedObservations[]> => {
  const { bindings, pairs } = request;
  if (pairs.size === 0) return { outcome: "ok", value: [] };
  const coverage = readCoverage({ ...request, files: [...pairs.keys()] });
  if (coverage.outcome === "failed") return coverage;
  const { covered, uncovered } = coverage.value;
  const unread = uncovered.map((file) => ({ reason: "no-tsconfig" as const, file }));
  return gatheredOutcomes({
    outcomes: [
      { outcome: "ok", value: [{ ...NOTHING_OBSERVED, withoutTypes: unread }] },
      ...covered.map((files) =>
        listedOutcome({ outcome: observeProgram({ bindings, pairs, covered: files }) }),
      ),
    ],
  });
};

export const observeTypedFiles = (request: {
  readonly files: readonly WalkerFile[];
  readonly pieces: readonly PreparedWalkerPiece[];
  readonly bindings: readonly CheckBinding[];
  readonly readTypeCoverage: ReadTypeCoverage;
  readonly typedChecks: AssessingRun | undefined;
}): RunnerOutcome<TypedObservations> => {
  const prepared = gatheredOutcomes({
    outcomes: request.files.flatMap((file) =>
      request.pieces.map((piece) => listedOutcome({ outcome: createFilePair({ file, piece }) })),
    ),
  });
  if (prepared.outcome === "failed") return prepared;
  const pairs = prepared.value.flatMap((entry) => (entry.kind === "typed" ? [entry.pair] : []));
  const observed = observePairs({
    bindings: request.bindings,
    pairs: request.typedChecks === "elsewhere" ? new Map() : Map.groupBy(pairs, ({ file }) => file),
    readTypeCoverage: request.readTypeCoverage,
  });
  if (observed.outcome === "failed") return observed;
  const hits = Map.groupBy(
    observed.value.flatMap((program) => program.hits),
    ({ file }) => file,
  );
  return {
    outcome: "ok",
    value: {
      hits: request.files.flatMap(({ file }) => hits.get(file) ?? []),
      measured: observed.value.flatMap(({ measured }) => measured),
      inapplicable: prepared.value.flatMap((entry) =>
        entry.kind === "skipped" ? entry.measurements : [],
      ),
      withoutTypes: observed.value.flatMap(({ withoutTypes }) => withoutTypes),
    },
  };
};
