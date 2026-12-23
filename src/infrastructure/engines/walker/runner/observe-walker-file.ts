import { z } from "zod";

import type { Anchor } from "../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../../../domain/result.ts";
import type {
  CheckHit,
  CheckNativeException,
} from "../../../../domain/runner/check-observations.ts";
import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import type { PieceOnOldNames, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { checkHitSchema } from "../../protocol/checks/check-wire.ts";
import { createPieceResultSchema } from "./piece-result-schema.ts";
import { type CodeLine, createCodeLines } from "./pieces/code-text.ts";
import {
  type DirectiveEscape,
  mapCommentsToInlineDisables,
  escapesOf,
} from "./pieces/type-directives.ts";
import type { PieceHit, WalkerFile } from "./pieces/walker-piece.ts";
import { mapPieceToRoot, type PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import type {
  CommentRange,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "./toolchain/typescript-parse.ts";
import {
  createOldNamesFailures,
  createPieceInvalidFailure,
  createPiecesOnOldNamesFailure,
  mapPieceFailureToRunnerFailure,
} from "./walker-piece-failure.ts";

type WalkerDirectiveException = Extract<CheckNativeException, { readonly kind: "inline-disable" }>;

export type WalkerFileObservations = {
  readonly hits: readonly CheckHit[];
  readonly nativeExceptions: readonly WalkerDirectiveException[];
  readonly applicable: readonly CheckAddressText[];
  readonly inapplicable: readonly CheckAddressText[];
};

export type ObserveWalkerFileRequest = {
  readonly file: WalkerFile;
  readonly pieces: readonly PreparedWalkerPiece[];
  readonly parse: TypeScriptParsePort;
  readonly escapes: readonly DirectiveEscape[];
};

export type ObserveWalkerFileResult = Result<WalkerFileObservations, RunnerFailure>;

type Outcome<Value> = Result<Value, RunnerFailure>;

const pieceHitsSchema = z.array(checkHitSchema.unwrap().omit({ file: true }).readonly());
type PieceCall = (argument: unknown) => unknown;
type PieceFinish = () => unknown;

const callSchema = z.function({ input: [z.unknown()], output: z.unknown() });
const functionSchema = <Callable extends (...observedArguments: never[]) => unknown>() =>
  z.custom<Callable>().superRefine((candidate, refinement) => {
    if (typeof candidate !== "function") {
      refinement.addIssue({ code: "invalid_type", expected: "function", input: candidate });
    }
  });
const fileCheckSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("skipped") }),
  z.object({ kind: z.literal("complete"), hits: pieceHitsSchema }),
  z.object({ kind: z.literal("syntax"), createObservers: callSchema }),
  z.object({ kind: z.literal("code-lines"), mapCodeLinesToHits: callSchema }),
]);
const filePreparationSchema = createPieceResultSchema({ value: fileCheckSchema });
const sourceObserversSchema = z.object({
  readNode: functionSchema<PieceCall>().optional(),
  readNodeEnd: functionSchema<PieceCall>().optional(),
  readComment: functionSchema<PieceCall>().optional(),
  readHits: functionSchema<PieceFinish>(),
});

type LoadedFileCheck = z.infer<typeof fileCheckSchema>;
type LoadedSourceObservers = z.infer<typeof sourceObserversSchema>;
type FilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly check: LoadedFileCheck;
};
type ActiveFilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly completion:
    | { readonly kind: "complete"; readonly hits: readonly PieceHit[] }
    | { readonly kind: "syntax"; readonly observers: LoadedSourceObservers };
};
type SyntaxFilePiece = {
  readonly piece: PreparedWalkerPiece;
  readonly observers: LoadedSourceObservers;
};
type FileTextCache = {
  readonly file: WalkerFile;
  readonly failure: () => RunnerFailure | undefined;
};

const thrownDetail = (request: { readonly thrown: unknown }): string =>
  request.thrown instanceof Error ? request.thrown.message : String(request.thrown);

const fileCheckMembersSchema = z.object({ value: z.unknown() });

type Gathered<Value> = {
  readonly values: readonly Value[];
  readonly onOldNames: readonly PieceOnOldNames[];
};

const createOnOldNamesFailure = (request: {
  readonly onOldNames: readonly PieceOnOldNames[];
  readonly failure: RunnerFailure;
}): Outcome<never> =>
  request.onOldNames.length === 0
    ? { outcome: "failed", error: request.failure }
    : createPiecesOnOldNamesFailure({
        pieces: [
          ...request.onOldNames,
          ...(request.failure.kind === "pieces-on-old-names" ? request.failure.pieces : []),
        ],
      });

const mapOutcomesToGathered = <Value>(request: {
  readonly outcomes: readonly Outcome<Value>[];
  readonly onOldNames: readonly PieceOnOldNames[];
}): Outcome<Gathered<Value>> =>
  request.outcomes.reduce<Outcome<Gathered<Value>>>(
    (gathered, next) => {
      if (gathered.outcome === "failed") return gathered;
      if (next.outcome === "ok") {
        return {
          outcome: "ok",
          value: { ...gathered.value, values: [...gathered.value.values, next.value] },
        };
      }
      if (next.error.kind === "pieces-on-old-names") {
        return {
          outcome: "ok",
          value: {
            ...gathered.value,
            onOldNames: [...gathered.value.onOldNames, ...next.error.pieces],
          },
        };
      }
      return createOnOldNamesFailure({
        onOldNames: gathered.value.onOldNames,
        failure: next.error,
      });
    },
    { outcome: "ok", value: { values: [], onOldNames: request.onOldNames } },
  );

const mapOnOldNamesToObserved = (request: {
  readonly onOldNames: readonly PieceOnOldNames[];
  readonly observed: ObserveWalkerFileResult;
}): ObserveWalkerFileResult => {
  if (request.observed.outcome === "failed") {
    return createOnOldNamesFailure({
      onOldNames: request.onOldNames,
      failure: request.observed.error,
    });
  }
  return request.onOldNames.length === 0
    ? request.observed
    : createPiecesOnOldNamesFailure({ pieces: request.onOldNames });
};

const createFileTextCache = (request: { readonly file: WalkerFile }): FileTextCache => {
  let text: Result<string, PieceFailure> | undefined;
  return {
    file: {
      file: request.file.file,
      readText: () => {
        text ??= request.file.readText();
        return text;
      },
    },
    failure: () =>
      text?.outcome === "failed" ? mapPieceFailureToRunnerFailure(text.error) : undefined,
  };
};

const prepareFile = (request: {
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
      detail: thrownDetail({ thrown }),
    });
  }
};

const parseSource = (request: {
  readonly file: WalkerFile;
  readonly parse: TypeScriptParsePort;
}): Outcome<SyntaxTree> => {
  const source = request.file.readText();
  if (source.outcome === "failed")
    return { outcome: "failed", error: mapPieceFailureToRunnerFailure(source.error) };
  try {
    return {
      outcome: "ok",
      value: request.parse.parse({ fileName: request.file.file, source: source.value }),
    };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file: request.file.file,
        detail: thrownDetail({ thrown }),
      },
    };
  }
};

const anchorAt = (request: { readonly tree: SyntaxTree; readonly position: number }): Anchor => {
  const position = Math.min(Math.max(request.position, 0), request.tree.text.length);
  const location = request.tree.getLineAndCharacterOfPosition(position);
  return { line: location.line + 1, column: location.character };
};

const createCodeLinesReader = (request: {
  readonly tree: SyntaxTree;
  readonly parse: TypeScriptParsePort;
}): (() => readonly CodeLine[]) => {
  let codeLines: readonly CodeLine[] | undefined;
  return () => {
    codeLines ??= createCodeLines({ sourceFile: request.tree, syntaxApi: request.parse.syntaxApi });
    return codeLines;
  };
};

const runCodeLinesCheck = (request: {
  readonly piece: PreparedWalkerPiece;
  readonly finish: PieceCall;
  readonly readCodeLines: () => readonly CodeLine[];
}): Outcome<ActiveFilePiece> => {
  const { piece } = request;
  try {
    const parsed = pieceHitsSchema.safeParse(
      request.finish({ codeLines: request.readCodeLines() }),
    );
    if (!parsed.success)
      return createPieceInvalidFailure({
        pieceRoot: mapPieceToRoot(piece),
        detail: parsed.error.message,
      });
    return { outcome: "ok", value: { piece, completion: { kind: "complete", hits: parsed.data } } };
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(piece),
      detail: thrownDetail({ thrown }),
    });
  }
};

const beginFile = (request: {
  readonly selected: FilePiece;
  readonly tree: SyntaxTree;
  readonly readCodeLines: () => readonly CodeLine[];
}): Outcome<ActiveFilePiece> => {
  const { piece, check } = request.selected;
  if (check.kind === "complete") return { outcome: "ok", value: { piece, completion: check } };
  if (check.kind === "skipped")
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(piece),
      detail: "a skipped file has no source observers",
    });
  if (check.kind === "code-lines")
    return runCodeLinesCheck({
      piece,
      finish: check.mapCodeLinesToHits,
      readCodeLines: request.readCodeLines,
    });
  try {
    const observers = check.createObservers({
      sourceFile: request.tree,
      createAnchor: (position: { readonly position: number }) =>
        anchorAt({ tree: request.tree, ...position }),
    });
    const pieceRoot = mapPieceToRoot(piece);
    const [onOldNames] = createOldNamesFailures({
      pieceRoot,
      members: observers,
      contract: "observers",
    });
    if (onOldNames !== undefined) return onOldNames;
    const parsed = sourceObserversSchema.safeParse(observers);
    if (!parsed.success)
      return createPieceInvalidFailure({ pieceRoot, detail: parsed.error.message });
    return {
      outcome: "ok",
      value: { piece, completion: { kind: "syntax", observers: parsed.data } },
    };
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(piece),
      detail: thrownDetail({ thrown }),
    });
  }
};

const visitSyntax = (request: {
  readonly tree: SyntaxTree;
  readonly parse: TypeScriptParsePort;
  readonly nextNode: () => "visit" | "stop";
  readonly enter: (node: SyntaxNode) => void;
  readonly leave: (node: SyntaxNode) => void;
  readonly comment: (range: CommentRange) => void;
}): void => {
  const emptyMembership = new Set<SyntaxNode>();
  const visit = (frame: {
    readonly node: SyntaxNode;
    readonly relation: "semantic" | "syntax";
    readonly membership: ReadonlySet<SyntaxNode>;
  }): void => {
    if (request.nextNode() === "stop") return;
    if (frame.relation === "semantic") request.enter(frame.node);
    request.parse.syntaxApi
      .getLeadingCommentRanges(request.tree.text, frame.node.pos)
      ?.forEach(request.comment);
    request.parse.syntaxApi
      .getTrailingCommentRanges(request.tree.text, frame.node.end)
      ?.forEach(request.comment);
    const membership =
      frame.relation === "semantic"
        ? new Set(request.parse.children({ node: frame.node }))
        : frame.node.kind === request.parse.syntaxApi.SyntaxKind.SyntaxList
          ? frame.membership
          : emptyMembership;
    frame.node.getChildren(request.tree).forEach((node) => {
      visit({ node, relation: membership.has(node) ? "semantic" : "syntax", membership });
    });
    if (frame.relation === "semantic") request.leave(frame.node);
  };
  visit({ node: request.tree, relation: "semantic", membership: emptyMembership });
};

const observeSource = (request: {
  readonly tree: SyntaxTree;
  readonly file: WalkerFile;
  readonly parse: TypeScriptParsePort;
  readonly sources: readonly SyntaxFilePiece[];
}): Outcome<readonly CommentRange[]> => {
  const seenComments = new Set<number>();
  const comments: CommentRange[] = [];
  let failure: RunnerFailure | undefined;
  const notify = (invoke: (source: SyntaxFilePiece) => unknown): void => {
    request.sources.forEach((source) => {
      if (failure !== undefined) return;
      try {
        invoke(source);
      } catch (thrown) {
        failure = createPieceInvalidFailure({
          pieceRoot: mapPieceToRoot(source.piece),
          detail: thrownDetail({ thrown }),
        }).error;
      }
    });
  };
  const comment = (range: CommentRange): void => {
    if (seenComments.has(range.pos)) return;
    seenComments.add(range.pos);
    comments.push(range);
    notify((source) => source.observers.readComment?.({ range }));
  };
  try {
    visitSyntax({
      tree: request.tree,
      parse: request.parse,
      nextNode: () => (failure === undefined ? "visit" : "stop"),
      enter: (node) => notify((source) => source.observers.readNode?.({ node })),
      leave: (node) => notify((source) => source.observers.readNodeEnd?.({ node })),
      comment,
    });
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file: request.file.file,
        detail: thrownDetail({ thrown }),
      },
    };
  }
  if (failure !== undefined) return { outcome: "failed", error: failure };
  return { outcome: "ok", value: comments };
};

const attributedHits = (request: {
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

const finishFile = (request: {
  readonly active: ActiveFilePiece;
}): Outcome<readonly PieceHit[]> => {
  if (request.active.completion.kind === "complete") {
    return attributedHits({ piece: request.active.piece, hits: request.active.completion.hits });
  }
  try {
    const parsed = pieceHitsSchema.safeParse(request.active.completion.observers.readHits());
    if (!parsed.success)
      return createPieceInvalidFailure({
        pieceRoot: mapPieceToRoot(request.active.piece),
        detail: parsed.error.message,
      });
    return attributedHits({ piece: request.active.piece, hits: parsed.data });
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: mapPieceToRoot(request.active.piece),
      detail: thrownDetail({ thrown }),
    });
  }
};

const completeFile = (request: {
  readonly file: WalkerFile;
  readonly active: readonly ActiveFilePiece[];
  readonly inapplicable: readonly CheckAddressText[];
  readonly nativeExceptions: readonly WalkerDirectiveException[];
}): ObserveWalkerFileResult => {
  const finished = mapOutcomesToGathered({
    outcomes: request.active.map((active) => finishFile({ active })),
    onOldNames: [],
  });
  if (finished.outcome === "failed") return finished;
  return {
    outcome: "ok",
    value: {
      hits: finished.value.values.flatMap((hits) =>
        hits.map((hit) => ({ ...hit, file: request.file.file })),
      ),
      nativeExceptions: request.nativeExceptions,
      inapplicable: request.inapplicable,
      applicable: request.active.flatMap((active) =>
        active.piece.bindings.map((binding) => binding.address),
      ),
    },
  };
};

const syntaxChecksOf = (request: {
  readonly active: readonly ActiveFilePiece[];
}): readonly CheckAddressText[] =>
  request.active.flatMap((active) =>
    active.completion.kind === "syntax"
      ? active.piece.bindings.map((binding) => binding.address)
      : [],
  );

const classifyPreparedPieces = (pieces: readonly FilePiece[]) => {
  const grouped = Map.groupBy(pieces, ({ check }) =>
    check.kind === "skipped" ? "inapplicable" : "applicable",
  );
  return {
    applicable: grouped.get("applicable") ?? [],
    inapplicable: (grouped.get("inapplicable") ?? []).flatMap(({ piece }) =>
      piece.bindings.map(({ address }) => address),
    ),
  };
};

const observeParsedFile = (request: {
  readonly file: WalkerFile;
  readonly parse: TypeScriptParsePort;
  readonly escapes: readonly DirectiveEscape[];
  readonly tree: SyntaxTree;
  readonly applicable: readonly FilePiece[];
  readonly inapplicable: readonly CheckAddressText[];
  readonly onOldNames: readonly PieceOnOldNames[];
}): ObserveWalkerFileResult => {
  const readCodeLines = createCodeLinesReader({ tree: request.tree, parse: request.parse });
  const active = mapOutcomesToGathered({
    outcomes: request.applicable.map((selected) =>
      beginFile({ selected, tree: request.tree, readCodeLines }),
    ),
    onOldNames: request.onOldNames,
  });
  if (active.outcome === "failed") return active;
  const { values, onOldNames } = active.value;
  const sources = values.flatMap((selected) =>
    selected.completion.kind === "syntax"
      ? [{ piece: selected.piece, observers: selected.completion.observers }]
      : [],
  );
  const observed: Outcome<readonly CommentRange[]> =
    sources.length === 0
      ? { outcome: "ok", value: [] }
      : observeSource({ tree: request.tree, file: request.file, parse: request.parse, sources });
  if (observed.outcome === "failed")
    return createOnOldNamesFailure({ onOldNames, failure: observed.error });
  return mapOnOldNamesToObserved({
    onOldNames,
    observed: completeFile({
      file: request.file,
      active: values,
      inapplicable: request.inapplicable,
      nativeExceptions: mapCommentsToInlineDisables({
        sourceFile: request.tree,
        syntaxApi: request.parse.syntaxApi,
        file: request.file.file,
        comments: observed.value,
        escapes: escapesOf({
          escapes: request.escapes,
          checks: syntaxChecksOf({ active: values }),
        }),
        anchorAt: ({ position }) => anchorAt({ tree: request.tree, position }),
      }),
    }),
  });
};

export const observeWalkerFile = (request: ObserveWalkerFileRequest): ObserveWalkerFileResult => {
  const cache = createFileTextCache(request);
  const file = cache.file;
  const prepared = mapOutcomesToGathered({
    outcomes: request.pieces.map((piece) => prepareFile({ piece, file })),
    onOldNames: [],
  });
  if (prepared.outcome === "failed") return prepared;
  const readFailure = cache.failure();
  if (readFailure !== undefined) {
    return createOnOldNamesFailure({ onOldNames: prepared.value.onOldNames, failure: readFailure });
  }
  const { applicable, inapplicable } = classifyPreparedPieces(prepared.value.values);
  if (!applicable.some((selected) => selected.check.kind !== "complete")) {
    return mapOnOldNamesToObserved({
      onOldNames: prepared.value.onOldNames,
      observed: completeFile({
        file,
        active: applicable.flatMap((selected) =>
          selected.check.kind === "complete"
            ? [{ piece: selected.piece, completion: selected.check }]
            : [],
        ),
        nativeExceptions: [],
        inapplicable,
      }),
    });
  }
  const parsed = parseSource({ file, parse: request.parse });
  if (parsed.outcome === "failed") {
    return createOnOldNamesFailure({
      onOldNames: prepared.value.onOldNames,
      failure: parsed.error,
    });
  }
  return observeParsedFile({
    file,
    parse: request.parse,
    escapes: request.escapes,
    tree: parsed.value,
    applicable,
    inapplicable,
    onOldNames: prepared.value.onOldNames,
  });
};
