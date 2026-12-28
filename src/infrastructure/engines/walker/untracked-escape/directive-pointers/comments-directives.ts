import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { typeDirectiveReaderFor } from "../../runner/pieces/type-directives.ts";
import type {
  PieceHit,
  SourceObservers,
  WholeRunWalkerPiece,
} from "../../runner/pieces/walker-piece.ts";
import type {
  CommentRange,
  SyntaxApi,
  SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import {
  createReferenceReader,
  type LocatedCheck,
  mapTextToLeadingReferences,
  mapTextToReferences,
  readLocatedChecks,
  type ReadReferenceStanding,
  type UnresolvedReference,
} from "./located-references.ts";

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

type CreateAnchor = (request: { readonly position: number }) => Anchor;

type FileContext = {
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: CreateAnchor;
  readonly checks: readonly LocatedCheck[];
  readonly readStanding: ReadReferenceStanding;
};

const mapUnresolvedToSnippet = (request: {
  readonly unresolved: UnresolvedReference;
  readonly snippet: string;
}): string =>
  request.unresolved.kind === "missing"
    ? `no tracked file at ${request.unresolved.path}: ${request.snippet}`
    : request.snippet;

const mapReferencesToHits = (
  request: Omit<FileContext, "sourceFile"> & {
    readonly references: readonly string[];
    readonly position: number;
    readonly snippet: string;
  },
): readonly PieceHit[] => {
  const { references, snippet } = request;
  const unresolved = request.checks.flatMap(({ binding, trackers }) => {
    const standing = request.readStanding({ references, trackers });
    return standing.kind === "tracked"
      ? []
      : [
          {
            check: binding.address,
            snippet: mapUnresolvedToSnippet({ unresolved: standing, snippet }),
          },
        ];
  });
  if (unresolved.length === 0) return [];
  const anchor = request.createAnchor({ position: request.position });
  return unresolved.map((hit) => ({ ...hit, anchor }));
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
      return mapReferencesToHits({
        ...request,
        references: mapTextToLeadingReferences({ text: afterTodo }),
        position,
        snippet: sourceFile.text.slice(position, sourceFile.getLineEndOfPosition(at)).trim(),
      });
    },
  );
};

const createSourceObservers = (
  request: FileContext & { readonly syntaxApi: SyntaxApi },
): SourceObservers => {
  const { sourceFile, syntaxApi } = request;
  const typeDirectiveOf = typeDirectiveReaderFor({ sourceFile, syntaxApi });
  const todoHits: PieceHit[] = [];
  const directiveHits: PieceHit[] = [];
  const typeDirectiveHits: PieceHit[] = [];
  const mapCommentToHits = (comment: {
    readonly text: string;
    readonly whole: string;
    readonly position: number;
  }): readonly PieceHit[] =>
    mapReferencesToHits({
      ...request,
      references: mapTextToReferences({ text: comment.text }),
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

export const check: WholeRunWalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi, uncheckedFiles = [] }) => {
    const checks = readLocatedChecks({ bindings });
    if (checks.outcome === "failed") return checks;
    const readStanding = createReferenceReader({
      repository,
      uncheckedFiles,
    });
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
                createSourceObservers({
                  sourceFile,
                  createAnchor,
                  checks: checks.value,
                  readStanding,
                  syntaxApi,
                }),
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
