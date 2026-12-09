import { ConfigCommentParser } from "@eslint/plugin-kit";

export type DisableClosing = "on-its-lines" | "by-enable";

export type InlineConfigComment =
  | {
      readonly kind: "disable";
      readonly ruleIds: readonly string[];
      readonly closing: DisableClosing;
    }
  | { readonly kind: "enable"; readonly ruleIds: readonly string[] }
  | { readonly kind: "rule-config"; readonly ruleIds: readonly string[] }
  | { readonly kind: "unparseable-rule-config" }
  | { readonly kind: "not-an-exception" };

type DirectiveLabelKind =
  | { readonly kind: "disable"; readonly closing: DisableClosing }
  | { readonly kind: "enable" | "rule-config" | "other" };

const DIRECTIVE_LABELS: ReadonlyMap<string, DirectiveLabelKind> = new Map([
  ["eslint-disable", { kind: "disable", closing: "by-enable" }],
  ["eslint-disable-line", { kind: "disable", closing: "on-its-lines" }],
  ["eslint-disable-next-line", { kind: "disable", closing: "on-its-lines" }],
  ["eslint-enable", { kind: "enable" }],
  ["eslint", { kind: "rule-config" }],
]);

const commentParser = new ConfigCommentParser();

const ruleConfigComment = (request: { readonly value: string }): InlineConfigComment => {
  const ruleConfig = commentParser.parseJSONLikeConfig(request.value);
  if (!ruleConfig.ok) {
    return { kind: "unparseable-rule-config" };
  }
  return { kind: "rule-config", ruleIds: Object.keys(ruleConfig.config) };
};

export const parseInlineConfigComment = (request: {
  readonly text: string;
}): InlineConfigComment => {
  const directive = commentParser.parseDirective(request.text);
  if (directive === undefined) {
    return { kind: "not-an-exception" };
  }
  const labelKind = DIRECTIVE_LABELS.get(directive.label) ?? { kind: "other" };
  switch (labelKind.kind) {
    case "other":
      return { kind: "not-an-exception" };
    case "disable":
      return {
        kind: "disable",
        ruleIds: Object.keys(commentParser.parseListConfig(directive.value)),
        closing: labelKind.closing,
      };
    case "enable":
      return {
        kind: "enable",
        ruleIds: Object.keys(commentParser.parseListConfig(directive.value)),
      };
    case "rule-config":
      return ruleConfigComment({ value: directive.value });
  }
};
