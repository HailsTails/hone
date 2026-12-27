import { mapCheckToAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../../../../domain/result.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { HonePluginFault } from "../../../../../domain/runner/tool-fault.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import type { Rule } from "../toolchain/eslint-instance.ts";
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

const mapMessagesToSymptomWords = (request: {
  readonly messages: Readonly<Record<string, string>>;
  readonly title: string;
}) =>
  Object.fromEntries(
    Object.entries(request.messages).map(([messageId, message]) => [
      messageId,
      `${request.title}: ${message}`,
    ]),
  );

const createCheckRule = (request: {
  readonly rule: PieceRule;
  readonly title: string;
}): Rule.RuleModule => ({
  meta: {
    ...request.rule.meta,
    ...(request.rule.meta.messages === undefined
      ? {}
      : {
          messages: mapMessagesToSymptomWords({
            messages: request.rule.meta.messages,
            title: request.title,
          }),
        }),
  },
  create: request.rule.create,
});

const createNamedRule = (request: {
  readonly source: PieceSource;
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
          createCheckRule({ rule, title: check.symptom.title }),
        ],
      };
};

export const createChecksPlugin = (request: {
  readonly sources: readonly PieceSource[];
}): Built<ChecksPlugin> => {
  const rules = everyOk({
    entries: request.sources,
    resolve: (source) => createNamedRule({ source }),
  });
  return rules.outcome === "failed"
    ? rules
    : { outcome: "ok", value: { meta: PLUGIN_META, rules: Object.fromEntries(rules.value) } };
};
