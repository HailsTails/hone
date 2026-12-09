import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { NonEmptyRuleIds } from "../../../../../domain/runner/checks-run-report.ts";
import type { MisnamedRuleId, VersionOneRuleId } from "../checks-runner/checks-run-types.ts";
import type { LintedMessage } from "../toolchain/eslint-instance.ts";
import { commentValueOf } from "./checks-comment-value.ts";
import {
  MISNAMED_DISABLE_RULE_ID,
  mapCommentToRuleIds,
  OWN_RULE_ID_PREFIX,
} from "./misnamed-disable-rule.ts";

type Misnaming =
  | { readonly kind: "names-no-check" }
  | { readonly kind: "version-1-id"; readonly replacedBy: NonEmptyRuleIds }
  | "named-right";

const NAMES_NO_CHECK: Misnaming = { kind: "names-no-check" };

const misnamingOf = (request: {
  readonly ruleId: string;
  readonly checkRuleIds: readonly string[];
  readonly versionOneRuleIds: readonly VersionOneRuleId[];
}): Misnaming => {
  if (
    !request.ruleId.startsWith(OWN_RULE_ID_PREFIX) ||
    request.checkRuleIds.includes(request.ruleId)
  ) {
    return "named-right";
  }
  const [first, ...rest] =
    request.versionOneRuleIds.find((candidate) => candidate.ruleId === request.ruleId)
      ?.replacedBy ?? [];
  return first === undefined
    ? NAMES_NO_CHECK
    : { kind: "version-1-id", replacedBy: [first, ...rest] };
};

export const misnamedRuleIdsIn = (request: {
  readonly file: RepoPath;
  readonly messages: readonly LintedMessage[];
  readonly checkRuleIds: readonly string[];
  readonly versionOneRuleIds: readonly VersionOneRuleId[];
}): readonly MisnamedRuleId[] =>
  request.messages
    .filter((message) => message.ruleId === MISNAMED_DISABLE_RULE_ID)
    .flatMap((message) =>
      mapCommentToRuleIds({ value: commentValueOf({ text: message.message }) }).flatMap(
        (ruleId) => {
          const misnaming = misnamingOf({
            ruleId,
            checkRuleIds: request.checkRuleIds,
            versionOneRuleIds: request.versionOneRuleIds,
          });
          return misnaming === "named-right"
            ? []
            : [
                {
                  ...misnaming,
                  ruleId,
                  file: request.file,
                  line: message.line,
                  text: message.message,
                },
              ];
        },
      ),
    );
