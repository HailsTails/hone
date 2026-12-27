import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type {
  LandingComment,
  LintLandingRequest,
} from "../../../protocol/landing/landing-reading-types.ts";
import { createSelectedNamedChecks } from "../checks-runner/checks-selection.ts";
import type { LintedMessage } from "../eslint-port/linted-file.ts";
import {
  INLINE_CONFIG_RULE_ID,
  mapCommentToMessageId,
} from "../native-exceptions/inline-config-rule.ts";
import { createEslintBindings } from "../pieces/eslint-binding.ts";
import { createProjectedNamedChecks } from "../projection/projected-checks.ts";
import { commentValueOf } from "./checks-comment-value.ts";
import { createNamedMessageReading } from "./lint-hits.ts";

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

export const mapLandingToEslintDirectives = (
  request: LintLandingRequest,
): Result<readonly CheckNativeException[], "unattributed"> => {
  const eslintBindings = createEslintBindings(request);
  if (eslintBindings.outcome === "failed") return { outcome: "failed", error: "unattributed" };
  const projected = createProjectedNamedChecks({
    checks: request.checks,
    eslintBindings: eslintBindings.value,
  });
  if (projected.outcome === "failed") return { outcome: "failed", error: "unattributed" };
  const selected = createSelectedNamedChecks({
    checks: request.checks,
    projected: projected.value,
  });
  if (selected.outcome === "failed") return { outcome: "failed", error: "unattributed" };
  const ruleIds = selected.value.map(({ ruleId }) => ruleId);
  const messages = request.comments.flatMap((comment) =>
    mapCommentToMessages({ comment, ruleIds }),
  );
  const read = gatheredOutcomes({
    outcomes: selected.value.map(({ address, ruleId }) =>
      listedOutcome({
        outcome: createNamedMessageReading({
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
