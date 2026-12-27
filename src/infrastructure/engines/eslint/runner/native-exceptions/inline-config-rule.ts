import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { type InlineConfigNode, inlineConfigNodesSchema } from "../pieces/eslint-plugin-schema.ts";
import { parseInlineConfigComment } from "./inline-config-parser.ts";

const INLINE_CONFIG_RULE = "inline-config";

export const WHOLE_FILE_LISTENER = "Program";

export const INLINE_CONFIG_RULE_ID = `${TOOL_IDENTITY.reservedEslintNamespace}/${INLINE_CONFIG_RULE}`;

export type InlineConfigMessageId = "inline-disable" | "inline-enable" | "inline-rule-config";

export const INLINE_CONFIG_UNREADABLE = "inline-config-unreadable";

type InlineConfigContext = {
  readonly sourceCode: { readonly getInlineConfigNodes?: () => readonly unknown[] };
  readonly report: (
    descriptor:
      | {
          readonly node: unknown;
          readonly messageId: InlineConfigMessageId;
          readonly data: { readonly text: string };
        }
      | { readonly node: unknown; readonly messageId: typeof INLINE_CONFIG_UNREADABLE },
  ) => void;
};

export type InlineConfigPlugin = {
  readonly rules: {
    readonly [INLINE_CONFIG_RULE]: {
      readonly meta: {
        readonly type: "problem";
        readonly schema: readonly [];
        readonly messages: Readonly<
          Record<InlineConfigMessageId | typeof INLINE_CONFIG_UNREADABLE, string>
        >;
      };
      readonly create: (context: InlineConfigContext) => {
        readonly [WHOLE_FILE_LISTENER]: (programNode?: unknown) => void;
      };
    };
  };
};

const commentText = (request: { readonly comment: InlineConfigNode }): string => {
  switch (request.comment.type) {
    case "Line":
      return `//${request.comment.value}`.trim();
    case "Block":
      return `/*${request.comment.value}*/`.trim();
  }
};

const selectionReach = (request: {
  readonly named: readonly string[];
  readonly ruleIds: readonly string[];
}): "names-selected-rule" | "names-no-selected-rule" =>
  request.named.some((ruleId) => request.ruleIds.includes(ruleId))
    ? "names-selected-rule"
    : "names-no-selected-rule";

export const mapCommentToMessageId = (request: {
  readonly text: string;
  readonly ruleIds: readonly string[];
}): InlineConfigMessageId | "not-reported" => {
  const parsed = parseInlineConfigComment({ text: request.text });
  switch (parsed.kind) {
    case "disable": {
      if (
        parsed.ruleIds.length > 0 &&
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
          "names-no-selected-rule"
      ) {
        return "not-reported";
      }
      return "inline-disable";
    }
    case "enable":
      return parsed.ruleIds.length === 0 ||
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
          "names-selected-rule"
        ? "inline-enable"
        : "not-reported";
    case "rule-config": {
      if (
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
        "names-no-selected-rule"
      ) {
        return "not-reported";
      }
      return "inline-rule-config";
    }
    case "unparseable-rule-config":
      return "inline-rule-config";
    case "not-an-exception":
      return "not-reported";
  }
};

const reportedComment = (request: {
  readonly context: InlineConfigContext;
  readonly comment: InlineConfigNode;
  readonly ruleIds: readonly string[];
}): void => {
  const messageId = mapCommentToMessageId({
    text: request.comment.value,
    ruleIds: request.ruleIds,
  });
  if (messageId === "not-reported") {
    return;
  }
  request.context.report({
    node: request.comment,
    messageId,
    data: { text: commentText({ comment: request.comment }) },
  });
};

const reportedProgram = (request: {
  readonly context: InlineConfigContext;
  readonly programNode: unknown;
  readonly ruleIds: readonly string[];
}): void => {
  const configNodes = inlineConfigNodesSchema.safeParse(
    request.context.sourceCode.getInlineConfigNodes?.(),
  );
  if (!configNodes.success) {
    request.context.report({ node: request.programNode, messageId: INLINE_CONFIG_UNREADABLE });
    return;
  }
  configNodes.data.forEach((comment) => {
    reportedComment({ context: request.context, comment, ruleIds: request.ruleIds });
  });
};

export const createInlineConfigPlugin = (request: {
  readonly ruleIds: readonly string[];
}): InlineConfigPlugin => ({
  rules: {
    [INLINE_CONFIG_RULE]: {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          "inline-disable": "{{text}}",
          "inline-enable": "{{text}}",
          "inline-rule-config": "{{text}}",
          [INLINE_CONFIG_UNREADABLE]: "inline configuration comments could not be read",
        },
      },
      create: (context) => ({
        [WHOLE_FILE_LISTENER]: (programNode) =>
          reportedProgram({ context, programNode, ruleIds: request.ruleIds }),
      }),
    },
  },
});
