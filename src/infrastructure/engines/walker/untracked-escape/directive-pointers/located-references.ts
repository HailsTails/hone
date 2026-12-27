import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import { createFilledFileExpression } from "../../../../../domain/glob-expression.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { LocatedPattern } from "../../../../../domain/settings/clause-settings/check-setting-values.ts";
import { readCheckSetting } from "../../runner/pieces/check-setting.ts";
import { NUMBERED_REFERENCE } from "../../runner/pieces/tracker-patterns.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";

const EVERY_REFERENCE = new RegExp(NUMBERED_REFERENCE.source, "g");
const LEADING_REFERENCE = new RegExp(`^\\s*(${NUMBERED_REFERENCE.source})`);

export type LocatedCheck = {
  readonly binding: CheckBinding;
  readonly trackers: readonly LocatedPattern[];
};

export type UnresolvedReference =
  | { readonly kind: "untracked" }
  | { readonly kind: "missing"; readonly path: string };

export type ReferenceStanding = { readonly kind: "tracked" } | UnresolvedReference;

const readLocatedCheck = (request: {
  readonly binding: CheckBinding;
}): Result<readonly LocatedCheck[], PieceFailure> => {
  const { binding } = request;
  const trackers = readCheckSetting({
    binding,
    name: "trackerPatterns",
    kind: "located-pattern-list",
  });
  return trackers.outcome === "failed"
    ? trackers
    : { outcome: "ok", value: [{ binding, trackers: trackers.value }] };
};

export const readLocatedChecks = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly LocatedCheck[], PieceFailure> =>
  gatheredOutcomes({ outcomes: request.bindings.map((binding) => readLocatedCheck({ binding })) });

export const mapTextToReferences = (request: { readonly text: string }): readonly string[] =>
  request.text.match(EVERY_REFERENCE) ?? [];

export const mapTextToLeadingReferences = (request: { readonly text: string }): readonly string[] =>
  LEADING_REFERENCE.exec(request.text)?.slice(1) ?? [];

type LocatedFile = { readonly path: string; readonly expression: RegExp };

const mapReferenceToFiles = (request: {
  readonly reference: string;
  readonly tracker: LocatedPattern;
}): readonly LocatedFile[] => {
  const { reference, tracker } = request;
  if (tracker.place === "outside") return [];
  const match = tracker.pattern.exec(reference);
  if (match === null) return [];
  const after = reference.length - match.index - match[0].length;
  const fillText = (text: string): string => {
    const replaced = reference.replace(tracker.pattern, text);
    return replaced.slice(match.index, replaced.length - after);
  };
  return [
    {
      path: fillText(tracker.path),
      expression: createFilledFileExpression({ glob: tracker.path, fillText }),
    },
  ];
};

export type ReadReferenceStanding = (request: {
  readonly references: readonly string[];
  readonly trackers: readonly LocatedPattern[];
}) => ReferenceStanding;

export const createReferenceReader = (options: {
  readonly repository: Pick<WalkerRepository, "files" | "readPresence">;
  readonly uncheckedFiles: readonly RepoPath[];
}): ReadReferenceStanding => {
  const mapReferenceToStanding = (request: {
    readonly reference: string;
    readonly trackers: readonly LocatedPattern[];
  }): ReferenceStanding => {
    const { reference, trackers } = request;
    const located = trackers.flatMap((tracker) => mapReferenceToFiles({ reference, tracker }));
    const [first] = located;
    if (first === undefined) {
      return trackers.some(({ pattern }) => pattern.test(reference))
        ? { kind: "tracked" }
        : { kind: "untracked" };
    }
    return located.some(
      ({ expression }) =>
        options.repository.files.some((file) => expression.test(file)) ||
        options.uncheckedFiles.some(
          (file) =>
            expression.test(file) && options.repository.readPresence({ file }) === "present",
        ),
    )
      ? { kind: "tracked" }
      : { kind: "missing", path: first.path };
  };
  return (request) => {
    const standings = request.references.map((reference) =>
      mapReferenceToStanding({ reference, trackers: request.trackers }),
    );
    return (
      standings.find(({ kind }) => kind === "tracked") ??
      standings.find(({ kind }) => kind === "missing") ?? { kind: "untracked" }
    );
  };
};
