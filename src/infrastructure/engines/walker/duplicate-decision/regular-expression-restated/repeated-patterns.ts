import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
import { typeScriptSourceEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type WrittenPattern = {
  readonly key: string;
  readonly written: string;
  readonly hit: Omit<PieceHit, "check">;
};

type FilePatterns = {
  readonly file: RepoPath;
  readonly patterns: readonly WrittenPattern[];
};

const createPatternKey = (written: string): string => {
  const flagsStart = written.lastIndexOf("/");
  const flags = [...written.slice(flagsStart + 1)]
    .toSorted((left, right) => compareCodeUnits({ left, right }))
    .join("");
  return `${written.slice(0, flagsStart + 1)}${flags}`;
};

const mapNodeToWrittenPattern = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): string | undefined =>
  request.syntaxApi.isRegularExpressionLiteral(request.node) ? request.node.text : undefined;

const mapFilesToWriters = (
  filesPatterns: readonly FilePatterns[],
): ReadonlyMap<string, ReadonlySet<RepoPath>> => {
  const writers = new Map<string, Set<RepoPath>>();
  filesPatterns.forEach(({ file, patterns }) => {
    patterns.forEach(({ key }) => {
      writers.set(key, new Set([...(writers.get(key) ?? []), file]));
    });
  });
  return writers;
};

const mapFileToFirstPatterns = (patterns: readonly WrittenPattern[]): readonly WrittenPattern[] =>
  patterns.filter(
    (pattern, index) => patterns.findIndex(({ key }) => key === pattern.key) === index,
  );

const createRepeatedPatternHits = (request: {
  readonly addresses: readonly CheckHit["check"][];
  readonly filesPatterns: readonly FilePatterns[];
}): readonly CheckHit[] => {
  const writers = mapFilesToWriters(request.filesPatterns);
  return request.filesPatterns.flatMap(({ file, patterns }) =>
    mapFileToFirstPatterns(patterns).flatMap(({ key, written, hit }) => {
      const [first, ...rest] = [...(writers.get(key) ?? [])]
        .filter((writer) => writer !== file)
        .toSorted((left, right) => compareCodeUnits({ left, right }));
      if (first === undefined) return [];
      return request.addresses.map((check) => ({
        ...hit,
        check,
        file,
        specifics: { pattern: written },
        alsoWrittenIn: [first, ...rest],
      }));
    }),
  );
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const filesPatterns: FilePatterns[] = [];
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) =>
          typeScriptSourceEligibility({ file }) === "skipped"
            ? { outcome: "ok", value: { kind: "skipped" } }
            : {
                outcome: "ok",
                value: {
                  kind: "syntax",
                  createObservers: ({ sourceFile, createAnchor }) => {
                    const patterns: WrittenPattern[] = [];
                    return {
                      readNode: ({ node }) => {
                        const written = mapNodeToWrittenPattern({ syntaxApi, node });
                        if (written === undefined) return;
                        patterns.push({
                          key: createPatternKey(written),
                          written,
                          hit: {
                            anchor: createAnchor({ position: node.getStart(sourceFile) }),
                            snippet: sourceSnippetOf(written),
                          },
                        });
                      },
                      readHits: () => {
                        filesPatterns.push({ file, patterns });
                        return [];
                      },
                    };
                  },
                },
              },
        readHits: () => ({
          outcome: "ok",
          value: createRepeatedPatternHits({
            addresses: bindings.map(({ address }) => address),
            filesPatterns,
          }),
        }),
      },
    };
  },
};
