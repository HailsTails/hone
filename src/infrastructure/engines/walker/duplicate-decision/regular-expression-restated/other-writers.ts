import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
import type { PieceHit } from "../../runner/pieces/walker-piece.ts";

export type WrittenPattern = {
  readonly key: string;
  readonly written: string;
  readonly hit: Omit<PieceHit, "check">;
};

export type FilePatterns = {
  readonly file: RepoPath;
  readonly patterns: readonly WrittenPattern[];
};

const SHOWN_OTHER_WRITERS = 3;

const mapFilesToWriters = (
  filesPatterns: readonly FilePatterns[],
): ReadonlyMap<string, ReadonlySet<RepoPath>> => {
  const writers = new Map<string, Set<RepoPath>>();
  filesPatterns.forEach(({ file, patterns }) => {
    patterns.forEach(({ key }) => {
      const known = writers.get(key);
      if (known === undefined) {
        writers.set(key, new Set([file]));
        return;
      }
      known.add(file);
    });
  });
  return writers;
};

const mapPatternsToFirstUses = (patterns: readonly WrittenPattern[]): readonly WrittenPattern[] =>
  patterns.filter(
    (pattern, index) => patterns.findIndex(({ key }) => key === pattern.key) === index,
  );

export const createRepeatedPatternHits = (request: {
  readonly addresses: readonly CheckHit["check"][];
  readonly filesPatterns: readonly FilePatterns[];
}): readonly CheckHit[] => {
  const writers = mapFilesToWriters(request.filesPatterns);
  return request.filesPatterns.flatMap(({ file, patterns }) =>
    mapPatternsToFirstUses(patterns).flatMap(({ key, written, hit }) => {
      const others = [...(writers.get(key) ?? [])]
        .filter((writer) => writer !== file)
        .toSorted((left, right) => compareCodeUnits({ left, right }));
      const [first, ...rest] = others.slice(0, SHOWN_OTHER_WRITERS);
      if (first === undefined) return [];
      return request.addresses.map((check) => ({
        ...hit,
        check,
        file,
        specifics: { pattern: written },
        alsoWrittenIn: {
          files: [first, ...rest],
          more: Math.max(0, others.length - SHOWN_OTHER_WRITERS),
        },
      }));
    }),
  );
};
