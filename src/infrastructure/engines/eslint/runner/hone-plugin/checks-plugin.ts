import { mapCheckToAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../../../../domain/result.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { HonePluginFault } from "../../../../../domain/runner/tool-fault.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import type { Rule } from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import { type PluginCheck } from "./check-rule-id.ts";

export type PieceSource = {
  readonly check: PluginCheck;
  readonly pieceFile: string;
  readonly ruleName: string;
  readonly plugin: LoadedEslintPlugin;
};

export type ChecksPlugin = {
  readonly meta: { readonly name: string; readonly version: string };
  readonly rules: Readonly<Record<string, Rule.RuleModule>>;
};

export type EditionRules = Pick<ChecksPlugin, "rules">;

export type EditionedChecksPlugin = ChecksPlugin & {
  readonly editions: Readonly<Record<string, EditionRules>>;
};

type PieceRule = LoadedEslintPlugin["rules"][string];

type PieceUnbuilt = Extract<HonePluginFault, { readonly kind: "piece-unbuilt" }>;

type Built<Value> = Result<Value, PieceUnbuilt>;

const PLUGIN_META = { name: `${TOOL_IDENTITY.packageName}/eslint-plugin`, version: "0.0.0-local" };

const NUMBERED_LEAD = /^CD-\d+: /;

export const inSymptomWords = (request: {
  readonly message: string;
  readonly title: string;
}): string => `${request.title}: ${request.message.replace(NUMBERED_LEAD, "")}`;

const unnumbered = (request: {
  readonly text: string | number | boolean | bigint | null | undefined;
}) => (typeof request.text === "string" ? request.text.replace(NUMBERED_LEAD, "") : request.text);

export const reportInSymptomWords = (request: {
  readonly descriptor: Rule.ReportDescriptor;
  readonly boundary: EslintMajorBoundary;
}): Rule.ReportDescriptor => {
  const reportData = request.boundary.reportDataOf({ descriptor: request.descriptor });
  return reportData === undefined
    ? request.descriptor
    : {
        ...request.descriptor,
        data: Object.fromEntries(
          Object.entries(reportData).map(([key, text]) => [key, unnumbered({ text })]),
        ),
      };
};

const contextInSymptomWords = (request: {
  readonly context: Rule.RuleContext;
  readonly boundary: EslintMajorBoundary;
}): Rule.RuleContext =>
  Object.create(request.context, {
    report: {
      value: (descriptor: Rule.ReportDescriptor) =>
        request.context.report(reportInSymptomWords({ descriptor, boundary: request.boundary })),
    },
  });

const messagesInSymptomWords = (request: {
  readonly messages: Readonly<Record<string, string>>;
  readonly title: string;
}) =>
  Object.fromEntries(
    Object.entries(request.messages).map(([messageId, message]) => [
      messageId,
      inSymptomWords({ message, title: request.title }),
    ]),
  );

const checkRuleOf = (request: {
  readonly rule: PieceRule;
  readonly title: string;
  readonly boundary: EslintMajorBoundary;
}): Rule.RuleModule => ({
  meta: {
    ...request.rule.meta,
    ...(request.rule.meta.messages === undefined
      ? {}
      : {
          messages: messagesInSymptomWords({
            messages: request.rule.meta.messages,
            title: request.title,
          }),
        }),
  },
  create: (context) =>
    request.rule.create(contextInSymptomWords({ context, boundary: request.boundary })),
});

const createNamedRule = (request: {
  readonly source: PieceSource;
  readonly boundary: EslintMajorBoundary;
}): Built<readonly [string, Rule.RuleModule]> => {
  const { check, pieceFile, ruleName } = request.source;
  const { rules } = request.source.plugin;
  const rule = Object.hasOwn(rules, ruleName) ? rules[ruleName] : undefined;
  return rule === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "piece-unbuilt",
          pieceFile,
          fault: { kind: "piece-rule-missing", rule: ruleName },
        },
      }
    : {
        outcome: "ok",
        value: [
          mapCheckToAddressText({ check }),
          checkRuleOf({ rule, title: check.symptom.title, boundary: request.boundary }),
        ],
      };
};

export const createChecksPlugin = (request: {
  readonly sources: readonly PieceSource[];
  readonly boundary: EslintMajorBoundary;
}): Built<ChecksPlugin> => {
  const rules = everyOk({
    entries: request.sources,
    resolve: (source) => createNamedRule({ source, boundary: request.boundary }),
  });
  return rules.outcome === "failed"
    ? rules
    : { outcome: "ok", value: { meta: PLUGIN_META, rules: Object.fromEntries(rules.value) } };
};
