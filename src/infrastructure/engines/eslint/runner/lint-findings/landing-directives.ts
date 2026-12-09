import type { EngineCheck } from "../../../../../application/ports/engine/engine-run.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import { selectedNamedChecksOf } from "../checks-runner/checks-selection.ts";
import { projectedNamedChecksOf } from "../projection/projected-checks.ts";
import {
  INLINE_CONFIG_RULE_ID,
  mapCommentToMessageId,
  type LintedMessage,
} from "../toolchain/eslint-instance.ts";
import { commentValueOf } from "./checks-comment-value.ts";
import { namedMessageReadingOf } from "./lint-hits.ts";

export type LandingComment = {
  readonly text: string;
  readonly line: number;
  readonly column: number;
};

const mapCommentToMessages = (request: {
  readonly comment: LandingComment;
  readonly ruleIds: readonly string[];
}): readonly LintedMessage[] => {
  const { comment } = request;
  const messageId = mapCommentToMessageId({
    text: commentValueOf({ text: comment.text }),
    ruleIds: request.ruleIds,
  });
  return messageId === "not-reported"
    ? []
    : [
        {
          ruleId: INLINE_CONFIG_RULE_ID,
          messageId,
          line: comment.line,
          column: comment.column,
          message: comment.text,
        },
      ];
};

export const mapLandingToEslintDirectives = (request: {
  readonly file: RepoPath;
  readonly comments: readonly LandingComment[];
  readonly bindings: readonly CheckBinding[];
  readonly checks: readonly EngineCheck[];
}): Result<readonly CheckNativeException[], "unattributed"> => {
  const projected = projectedNamedChecksOf(request);
  if (projected.outcome === "failed") return { outcome: "failed", error: "unattributed" };
  const selected = selectedNamedChecksOf({ checks: request.checks, projected: projected.value });
  if (selected.outcome === "failed") return { outcome: "failed", error: "unattributed" };
  const ruleIds = selected.value.map(({ ruleId }) => ruleId);
  const messages = request.comments.flatMap((comment) =>
    mapCommentToMessages({ comment, ruleIds }),
  );
  const read = gatheredOutcomes({
    outcomes: selected.value.map(({ address, ruleId }) =>
      listedOutcome({
        outcome: namedMessageReadingOf({
          file: request.file,
          messages,
          selected: [{ ruleId, check: address }],
        }),
      }),
    ),
  });
  return read.outcome === "failed"
    ? { outcome: "failed", error: "unattributed" }
    : { outcome: "ok", value: read.value.flatMap(({ nativeExceptions }) => nativeExceptions) };
};
