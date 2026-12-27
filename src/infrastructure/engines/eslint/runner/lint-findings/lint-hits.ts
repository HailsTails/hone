import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type {
  ReportedSpecifics,
  Specific,
} from "../../../../../domain/language-layer/specifics.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import type {
  CheckHit,
  CheckNativeException,
  DirectiveExtent,
} from "../../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createSpanSpecifics } from "../../../protocol/reported-span/span-specifics.ts";
import { CUT_MARK, SNIPPET_LIMIT } from "../../../protocol/runner-module/snippet.ts";
import {
  type DisableClosing,
  parseInlineConfigComment,
} from "../native-exceptions/inline-config-parser.ts";
import { INLINE_CONFIG_RULE_ID, type LintedMessage } from "../toolchain/eslint-instance.ts";
import { commentValueOf } from "./checks-comment-value.ts";

export type RuleHit = {
  readonly clause: ClauseAddress;
  readonly line: number;
  readonly column: number;
};

type Outcome<Value> = Result<Value, RunnerFailure>;

const INLINE_DISABLE = "inline-disable";

const INLINE_RULE_CONFIG = "inline-rule-config";

const INLINE_ENABLE = "inline-enable";

type RuleTarget<Identity> = { readonly ruleId: string; readonly identity: Identity };
type ReportedReach =
  | { readonly kind: "spanned"; readonly endLine: number; readonly endColumn: number }
  | { readonly kind: "point" };
type MessagePosition = { readonly line: number; readonly column: number };
type RuleLocation = MessagePosition & { readonly reach: ReportedReach };
type LocatedRule<Identity> = RuleLocation & { readonly identity: Identity };

type InlineLocation<Identity> = {
  readonly identity: Identity;
  readonly file: RepoPath;
  readonly line: number;
  readonly text: string;
};

type InlineRule<Identity> = InlineLocation<Identity> &
  (
    | {
        readonly kind: typeof INLINE_DISABLE;
        readonly reach: "selected-rule" | "all-rules";
        readonly extent: DirectiveExtent;
      }
    | { readonly kind: typeof INLINE_RULE_CONFIG }
  );

type InlineEnable = MessagePosition & { readonly ruleIds: readonly string[] };

type RuleReading<Identity> = {
  readonly ruleHits: readonly LocatedRule<Identity>[];
  readonly nativeExceptions: readonly InlineRule<Identity>[];
};

type InlineReading<Identity> = {
  readonly rules: readonly RuleTarget<Identity>[];
  readonly reach: "selected-rule" | "all-rules";
  readonly closing: DisableClosing;
};

const createNamedRuleReading = <Identity>(request: {
  readonly ruleIds: readonly string[];
  readonly selected: readonly RuleTarget<Identity>[];
  readonly closing: DisableClosing;
}): InlineReading<Identity> => ({
  rules: request.selected.filter((entry) => request.ruleIds.includes(entry.ruleId)),
  reach: "selected-rule",
  closing: request.closing,
});

const mapCommentToInlineReading = <Identity>(request: {
  readonly text: string;
  readonly selected: readonly RuleTarget<Identity>[];
}): InlineReading<Identity> => {
  const parsed = parseInlineConfigComment({ text: commentValueOf({ text: request.text }) });
  switch (parsed.kind) {
    case "disable":
      return parsed.ruleIds.length === 0
        ? { rules: request.selected, reach: "all-rules", closing: parsed.closing }
        : createNamedRuleReading({ ...parsed, selected: request.selected });
    case "rule-config":
      return createNamedRuleReading({
        ...parsed,
        selected: request.selected,
        closing: "on-its-lines",
      });
    case "unparseable-rule-config":
      return { rules: request.selected, reach: "all-rules", closing: "on-its-lines" };
    case "enable":
    case "not-an-exception":
      return { rules: [], reach: "selected-rule", closing: "on-its-lines" };
  }
};

const mapMessageToEnables = (request: {
  readonly message: LintedMessage;
}): readonly InlineEnable[] => {
  const { message } = request;
  if (message.ruleId !== INLINE_CONFIG_RULE_ID || message.messageId !== INLINE_ENABLE) return [];
  const parsed = parseInlineConfigComment({ text: commentValueOf({ text: message.message }) });
  return parsed.kind === "enable"
    ? [{ line: message.line, column: message.column, ruleIds: parsed.ruleIds }]
    : [];
};

const createDirectiveExtent = (request: {
  readonly closing: DisableClosing;
  readonly ruleId: string;
  readonly message: LintedMessage;
  readonly enables: readonly InlineEnable[];
}): DirectiveExtent => {
  const { message } = request;
  const closed = request.enables.some(
    (enable) =>
      (enable.line > message.line ||
        (enable.line === message.line && enable.column > message.column)) &&
      (enable.ruleIds.length === 0 || enable.ruleIds.includes(request.ruleId)),
  );
  return request.closing === "on-its-lines" || closed ? "lines" : "to-end-of-file";
};

const createInlineRule = <Identity>(request: {
  readonly kind: typeof INLINE_DISABLE | typeof INLINE_RULE_CONFIG;
  readonly reach: InlineReading<Identity>["reach"];
  readonly extent: DirectiveExtent;
  readonly identity: Identity;
  readonly file: RepoPath;
  readonly message: LintedMessage;
}): InlineRule<Identity> => {
  const located = {
    identity: request.identity,
    file: request.file,
    line: request.message.line,
    text: request.message.message,
  };
  return request.kind === INLINE_DISABLE
    ? { kind: request.kind, ...located, reach: request.reach, extent: request.extent }
    : { kind: request.kind, ...located };
};

const inlineExceptionKindOf = (request: {
  readonly messageId: string | undefined;
}): typeof INLINE_DISABLE | typeof INLINE_RULE_CONFIG | "not-inline" =>
  request.messageId === INLINE_DISABLE || request.messageId === INLINE_RULE_CONFIG
    ? request.messageId
    : "not-inline";

const mapMessageToInlineRules = <Identity>(request: {
  readonly message: LintedMessage;
  readonly file: RepoPath;
  readonly selected: readonly RuleTarget<Identity>[];
  readonly enables: readonly InlineEnable[];
}): Outcome<readonly InlineRule<Identity>[]> => {
  const message = request.message;
  const kind = inlineExceptionKindOf({ messageId: message.messageId });
  if (kind === "not-inline") {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: `${request.file}: ${message.message}` },
      },
    };
  }
  const reading = mapCommentToInlineReading({ text: message.message, selected: request.selected });
  return {
    outcome: "ok",
    value: reading.rules.map(({ identity, ruleId }) =>
      createInlineRule({
        kind,
        reach: reading.reach,
        extent: createDirectiveExtent({
          closing: reading.closing,
          ruleId,
          message,
          enables: request.enables,
        }),
        identity,
        file: request.file,
        message,
      }),
    ),
  };
};

const mapMessageToRuleReadings = <Identity>(request: {
  readonly message: LintedMessage;
  readonly file: RepoPath;
  readonly selected: readonly RuleTarget<Identity>[];
  readonly enables: readonly InlineEnable[];
}): Outcome<readonly RuleReading<Identity>[]> => {
  if (request.message.ruleId === INLINE_CONFIG_RULE_ID) {
    if (request.message.messageId === INLINE_ENABLE) return { outcome: "ok", value: [] };
    const nativeExceptions = mapMessageToInlineRules(request);
    return nativeExceptions.outcome === "failed"
      ? nativeExceptions
      : { outcome: "ok", value: [{ ruleHits: [], nativeExceptions: nativeExceptions.value }] };
  }
  const rule = request.selected.find((entry) => entry.ruleId === request.message.ruleId);
  if (rule === undefined) {
    return { outcome: "ok", value: [] };
  }
  const { line, column, endLine, endColumn } = request.message;
  return {
    outcome: "ok",
    value: [
      {
        ruleHits: [
          {
            identity: rule.identity,
            line,
            column,
            reach:
              endLine === undefined || endColumn === undefined
                ? { kind: "point" }
                : { kind: "spanned", endLine, endColumn },
          },
        ],
        nativeExceptions: [],
      },
    ],
  };
};

const createRuleReading = <Identity>(request: {
  readonly file: RepoPath;
  readonly messages: readonly LintedMessage[];
  readonly selected: readonly RuleTarget<Identity>[];
}): Outcome<RuleReading<Identity>> => {
  const enables = request.messages.flatMap((message) => mapMessageToEnables({ message }));
  const readings = gatheredOutcomes({
    outcomes: request.messages.map((message) =>
      mapMessageToRuleReadings({
        message,
        file: request.file,
        selected: request.selected,
        enables,
      }),
    ),
  });
  return readings.outcome === "failed"
    ? readings
    : {
        outcome: "ok",
        value: {
          ruleHits: readings.value.flatMap((reading) => reading.ruleHits),
          nativeExceptions: readings.value.flatMap((reading) => reading.nativeExceptions),
        },
      };
};

type NamedRule = { readonly ruleId: string; readonly check: CheckAddressText };

type NamedMessageReading<Rule extends NamedRule> = {
  readonly ruleHits: readonly (RuleLocation & Omit<Rule, "ruleId">)[];
  readonly nativeExceptions: readonly CheckNativeException[];
};

export const namedMessageReadingOf = <Rule extends NamedRule>(request: {
  readonly file: RepoPath;
  readonly messages: readonly LintedMessage[];
  readonly selected: readonly Rule[];
}): Outcome<NamedMessageReading<Rule>> => {
  const read = createRuleReading({
    ...request,
    selected: request.selected.map(({ ruleId, ...identity }) => ({ ruleId, identity })),
  });
  if (read.outcome === "failed") return read;
  const nativeExceptions = read.value.nativeExceptions.map(
    ({ identity, ...native }): CheckNativeException =>
      native.kind === INLINE_DISABLE
        ? {
            ...native,
            check: identity.check,
            reach: native.reach === "all-rules" ? "every-selected-check" : "one-check",
          }
        : { ...native, check: identity.check },
  );
  return {
    outcome: "ok",
    value: {
      ruleHits: read.value.ruleHits.map(({ identity, ...location }) => ({
        ...location,
        ...identity,
      })),
      nativeExceptions,
    },
  };
};

export const lineSnippet = (request: {
  readonly line: string;
  readonly column: number;
}): string => {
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

const anchoredHit = (request: {
  readonly file: RepoPath;
  readonly location: RuleLocation;
  readonly lines: readonly string[];
}) => ({
  file: request.file,
  anchor: { line: request.location.line, column: request.location.column - 1 },
  snippet: lineSnippet({
    line: request.lines[request.location.line - 1] ?? "",
    column: request.location.column,
  }),
});

export const namedHitsCutFrom = (request: {
  readonly file: RepoPath;
  readonly ruleHits: NamedMessageReading<
    NamedRule & { readonly reported: readonly Specific[] }
  >["ruleHits"];
  readonly lines: readonly string[];
}): readonly CheckHit[] =>
  request.ruleHits.map(({ check, reported, ...location }) => ({
    ...anchoredHit({ ...request, location }),
    check,
    ...mapLocationToSpanSpecifics({ location, reported, lines: request.lines }),
  }));
