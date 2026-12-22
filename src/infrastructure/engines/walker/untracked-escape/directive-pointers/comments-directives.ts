import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import {
  type TrackedCheck,
  type Tracking,
  trackedChecksOf,
  trackingAnywhere,
  trackingAtStart,
} from "../../runner/pieces/tracker-patterns.ts";
import { typeDirectiveReaderFor } from "../../runner/pieces/type-directives.ts";
import type { PieceHit, SourceObservers, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  CommentRange,
  SyntaxApi,
  SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const TODO_PATTERN = /\/\/\s*TODO\b/;
const LINTER_DIRECTIVE_PATTERN =
  /^(?:\/\/|\/\*)\s*((?:biome-ignore(?:-all|-start|-end)?|(?:eslint|oxlint)-(?:disable(?:-line|-next-line)?|enable)|eslint(?=\s)))\b/;
const textAfter = (request: {
  readonly pattern: RegExp;
  readonly text: string;
}): string | undefined => {
  const marker = request.pattern.exec(request.text);
  return marker === null ? undefined : request.text.slice(marker.index + marker[0].length);
};

const untrackedChecks = (request: {
  readonly trackedChecks: readonly TrackedCheck[];
  readonly text: string;
  readonly tracking: (request: {
    readonly text: string;
    readonly tracked: TrackedCheck;
  }) => Tracking;
}): readonly TrackedCheck[] =>
  request.trackedChecks.filter(
    (tracked) => request.tracking({ text: request.text, tracked }) === "untracked",
  );

type CreateAnchor = (request: { readonly position: number }) => Anchor;

type FileContext = {
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: CreateAnchor;
  readonly trackedChecks: readonly TrackedCheck[];
};

const mapUntrackedToHits = (request: {
  readonly untracked: readonly TrackedCheck[];
  readonly createAnchor: CreateAnchor;
  readonly position: number;
  readonly snippet: string;
}): readonly PieceHit[] => {
  if (request.untracked.length === 0) return [];
  const anchor = request.createAnchor({ position: request.position });
  return request.untracked.map((tracked) => ({
    check: tracked.binding.address,
    anchor,
    snippet: request.snippet,
  }));
};

const mapCommentToTaskHits = (
  request: FileContext & { readonly range: CommentRange },
): readonly PieceHit[] => {
  const { sourceFile, range } = request;
  return [...sourceFile.text.slice(range.pos, range.end).matchAll(/^.*$/gm)].flatMap(
    (commentLine) => {
      const afterTodo = textAfter({ pattern: TODO_PATTERN, text: commentLine[0] });
      if (afterTodo === undefined) return [];
      const at = range.pos + commentLine.index;
      const position = sourceFile.getPositionOfLineAndCharacter(
        sourceFile.getLineAndCharacterOfPosition(at).line,
        0,
      );
      return mapUntrackedToHits({
        untracked: untrackedChecks({
          trackedChecks: request.trackedChecks,
          text: afterTodo,
          tracking: trackingAtStart,
        }),
        createAnchor: request.createAnchor,
        position,
        snippet: sourceFile.text.slice(position, sourceFile.getLineEndOfPosition(at)).trim(),
      });
    },
  );
};

const createSourceObservers = (
  request: FileContext & { readonly syntaxApi: SyntaxApi },
): SourceObservers => {
  const { sourceFile, createAnchor, trackedChecks, syntaxApi } = request;
  const typeDirectiveOf = typeDirectiveReaderFor({ sourceFile, syntaxApi });
  const todoHits: PieceHit[] = [];
  const directiveHits: PieceHit[] = [];
  const typeDirectiveHits: PieceHit[] = [];
  const mapCommentToHits = (comment: {
    readonly text: string;
    readonly whole: string;
    readonly position: number;
  }): readonly PieceHit[] =>
    mapUntrackedToHits({
      untracked: untrackedChecks({ trackedChecks, text: comment.text, tracking: trackingAnywhere }),
      createAnchor,
      position: comment.position,
      snippet: comment.whole.trim(),
    });
  return {
    readComment: ({ range }) => {
      todoHits.push(...mapCommentToTaskHits({ ...request, range }));
      const whole = sourceFile.text.slice(range.pos, range.end);
      const typeDirective = typeDirectiveOf({ range });
      if (typeDirective !== undefined) {
        typeDirectiveHits.push(
          ...mapCommentToHits({ text: typeDirective.tail, whole, position: range.pos }),
        );
        return;
      }
      if (LINTER_DIRECTIVE_PATTERN.exec(whole)?.[1] === undefined) return;
      directiveHits.push(...mapCommentToHits({ text: whole, whole, position: range.pos }));
    },
    readHits: () => {
      const tasksByCheckAndLine = Map.groupBy(
        todoHits,
        ({ check, anchor }) => `${check}:${anchor.line}`,
      );
      const firstTasks = [...tasksByCheckAndLine.values()].flatMap((tasks) => tasks.slice(0, 1));
      return [...firstTasks, ...directiveHits, ...typeDirectiveHits];
    },
  };
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const settled = trackedChecksOf({ bindings });
    if (settled.outcome === "failed") return settled;
    const trackedChecks = settled.value;
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (sourceEligibility({ file }) === "excluded") {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) =>
                createSourceObservers({ sourceFile, createAnchor, trackedChecks, syntaxApi }),
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
