import { z } from "zod";

import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { RuleContext, RuleMeta } from "../../../protocol/plugin-rules/rule-sites.ts";
import { parseInlineConfigComment } from "../native-exceptions/inline-config-parser.ts";
import { WHOLE_FILE_LISTENER } from "../native-exceptions/inline-config-rule.ts";
import { inlineConfigNodeSchema } from "../pieces/eslint-plugin-schema.ts";

const positionSchema = z.object({ line: z.number(), column: z.number() });

const commentSchema = inlineConfigNodeSchema.extend({
  loc: z.object({ start: positionSchema, end: positionSchema }),
});

type LintComment = z.output<typeof commentSchema>;

export const MISNAMED_DISABLE_RULE = "misnamed-disable";

export const MISNAMED_DISABLE_RULE_ID = `${TOOL_IDENTITY.ownRuleSet}/${MISNAMED_DISABLE_RULE}`;

export const OWN_RULE_ID_PREFIX = `${TOOL_IDENTITY.ownRuleSet}/`;

const mapCommentToText = (request: { readonly comment: LintComment }): string => {
  switch (request.comment.type) {
    case "Line":
      return `//${request.comment.value}`.trim();
    case "Block":
      return `/*${request.comment.value}*/`.trim();
  }
};

export const mapCommentToRuleIds = (request: { readonly value: string }): readonly string[] => {
  const parsed = parseInlineConfigComment({ text: request.value });
  switch (parsed.kind) {
    case "disable":
    case "rule-config":
      return parsed.ruleIds;
    case "enable":
    case "unparseable-rule-config":
    case "not-an-exception":
      return [];
  }
};

const mapCommentToNaming = (request: {
  readonly comment: LintComment;
  readonly checkRuleIds: readonly string[];
}): "names-one" | "names-none" =>
  mapCommentToRuleIds({ value: request.comment.value }).some(
    (ruleId) => ruleId.startsWith(OWN_RULE_ID_PREFIX) && !request.checkRuleIds.includes(ruleId),
  )
    ? "names-one"
    : "names-none";

type CommentsContext = Pick<RuleContext, "report"> & {
  readonly sourceCode: { readonly getAllComments: () => readonly unknown[] };
};

type MisnamedComment = { readonly comment: LintComment; readonly text: string };

export const mapCommentsToMisnamed = (request: {
  readonly comments: readonly unknown[];
  readonly checkRuleIds: readonly string[];
}): readonly MisnamedComment[] => {
  return request.comments
    .flatMap((written) => {
      const parsed = commentSchema.safeParse(written);
      return parsed.success ? [parsed.data] : [];
    })
    .filter(
      (comment) =>
        mapCommentToNaming({ comment, checkRuleIds: request.checkRuleIds }) === "names-one",
    )
    .map((comment) => ({ comment, text: mapCommentToText({ comment }) }));
};

type FileListener = { readonly [WHOLE_FILE_LISTENER]: () => void };

const MISNAMED_DISABLE_META: RuleMeta = {
  type: "problem",
  docs: {
    description: "Reports a disable comment naming a rule of Hone's namespace that is no check.",
  },
  schema: [],
  messages: { misnamed: "{{text}}" },
};

const createCommentsListener = (request: {
  readonly context: CommentsContext;
  readonly checkRuleIds: readonly string[];
}): FileListener => ({
  [WHOLE_FILE_LISTENER]: () => {
    mapCommentsToMisnamed({
      comments: request.context.sourceCode.getAllComments(),
      checkRuleIds: request.checkRuleIds,
    }).forEach((misnamed) => {
      request.context.report({
        loc: misnamed.comment.loc,
        messageId: "misnamed",
        data: { text: misnamed.text },
      });
    });
  },
});

export const createMisnamedDisableRule = (request: {
  readonly checkRuleIds: readonly string[];
}) => ({
  meta: MISNAMED_DISABLE_META,
  create: (context: CommentsContext): FileListener =>
    createCommentsListener({ context, checkRuleIds: request.checkRuleIds }),
});
