import type {
  ReportedSpecifics,
  Specific,
} from "../../../../../domain/language-layer/specifics.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
import { createSpanSpecifics } from "../../../protocol/reported-span/span-specifics.ts";
import { CUT_MARK, SNIPPET_LIMIT } from "../../../protocol/runner-module/snippet.ts";
import type { NamedMessageReading, NamedRule, RuleLocation } from "./lint-hits.ts";

const createSnippet = (request: { readonly line: string; readonly column: number }): string => {
  const trimmed = request.line.trim();
  return trimmed.length > SNIPPET_LIMIT
    ? `${CUT_MARK}${request.line.slice(request.column - 1)}`
    : trimmed;
};

const readSpanText = (request: {
  readonly location: RuleLocation & { readonly reach: { readonly kind: "spanned" } };
  readonly lines: readonly string[];
}): string => {
  const { line, column, reach } = request.location;
  return request.lines
    .slice(line - 1, reach.endLine)
    .map((text, offset) => {
      const start = offset === 0 ? column - 1 : 0;
      return line + offset === reach.endLine
        ? text.slice(start, reach.endColumn - 1)
        : text.slice(start);
    })
    .join("\n");
};

const mapLocationToSpanSpecifics = (request: {
  readonly location: RuleLocation;
  readonly reported: readonly Specific[];
  readonly lines: readonly string[];
}): { readonly specifics?: ReportedSpecifics } => {
  const { location } = request;
  switch (location.reach.kind) {
    case "point":
      return {};
    case "spanned":
      return createSpanSpecifics({
        reported: request.reported,
        spanText: readSpanText({
          location: { ...location, reach: location.reach },
          lines: request.lines,
        }),
      });
  }
};

const createAnchoredHit = (request: {
  readonly file: RepoPath;
  readonly location: RuleLocation;
  readonly lines: readonly string[];
}) => ({
  file: request.file,
  anchor: { line: request.location.line, column: request.location.column - 1 },
  snippet: createSnippet({
    line: request.lines[request.location.line - 1] ?? "",
    column: request.location.column,
  }),
});

export const mapRuleHitsToCheckHits = (request: {
  readonly file: RepoPath;
  readonly ruleHits: NamedMessageReading<
    NamedRule & { readonly reported: readonly Specific[] }
  >["ruleHits"];
  readonly lines: readonly string[];
}): readonly CheckHit[] =>
  request.ruleHits.map(({ check, reported, ...location }) => ({
    ...createAnchoredHit({ ...request, location }),
    check,
    ...mapLocationToSpanSpecifics({ location, reported, lines: request.lines }),
  }));
