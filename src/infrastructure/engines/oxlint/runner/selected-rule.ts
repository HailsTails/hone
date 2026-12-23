import { z } from "zod";

import type { Result } from "../../../../domain/result.ts";
import {
  type HoneCheckOptions,
  nonNullAssertionMessage,
} from "../../../../domain/rule-set/check-options.ts";
import { createRuleSetFacts } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PieceFault } from "../../../../domain/runner/piece-fault.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { ReadonlyJsonValue } from "../../../../domain/settings/json-values/json-value.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import {
  pluginModulePathSchema,
  pluginNamespaceSchema,
} from "../../protocol/plugin-settings/plugin-source-schema.ts";
import {
  optionsByEditionSchema,
  ruleOptionsOf,
  ruleOptionsSchema,
} from "../../protocol/plugin-settings/rule-options.ts";
import {
  typescriptEslintClassOptions,
  typescriptEslintNamingOptions,
} from "../../protocol/plugin-settings/typescript-eslint-options.ts";

const createArguments = (options: HoneCheckOptions): readonly ReadonlyJsonValue[] => {
  switch (options.kind) {
    case "parameter-count":
      return [{ max: options.maximumSlots, countVoidThis: options.voidReceiver === "count" }];
    case "parameter-reassignment":
      return [{ props: options.assignments === "binding-and-properties" }];
    case "static-members-only":
      return typescriptEslintClassOptions(options);
    case "naming-convention":
      return typescriptEslintNamingOptions(options);
    case "non-null-assertions":
      return options.rejects.map((assertion) => ({
        selector: assertion === "asserted-value" ? "TSNonNullExpression" : "[definite=true]",
        message: nonNullAssertionMessage[assertion],
      }));
    case "skipped-tests":
      return options.coverage === "including-conditional-and-todo" ? ["conditional-and-todo"] : [];
  }
};

const OXLINT_RULES = [
  "typescript/no-explicit-any",
  "eslint/max-params",
  "eslint/no-param-reassign",
  "eslint/no-nested-ternary",
] as const;

type OxlintRule = (typeof OXLINT_RULES)[number];

export const mapToShortRuleId = (id: string): string => id.replace(/^eslint\//u, "");

const optionFields = {
  options: ruleOptionsSchema.optional(),
  optionsByEdition: optionsByEditionSchema.optional(),
};

const nativeSettingsSchema = z.strictObject({ rule: z.enum(OXLINT_RULES), ...optionFields });

const pluginSettingsSchema = z.strictObject({
  pluginNamespace: pluginNamespaceSchema,
  rule: z.string().min(1),
  module: pluginModulePathSchema,
  peer: z.literal("typescript-eslint").optional(),
  ...optionFields,
});

const path = createDefaultPathPort({});

const createPieceFailure = (request: {
  readonly pieceRoot: string;
  readonly fault: PieceFault;
}): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.fault },
});

export type SelectedOxlintRule =
  | {
      readonly kind: "native";
      readonly id: OxlintRule;
      readonly options: readonly ReadonlyJsonValue[];
    }
  | {
      readonly kind: "plugin";
      readonly namespace: string;
      readonly peerFolder?: string;
      readonly id: string;
      readonly module: string;
      readonly options: readonly ReadonlyJsonValue[];
    };

export const listPeerFolders = (rules: readonly SelectedOxlintRule[]): readonly string[] =>
  rules.flatMap((rule) =>
    rule.kind === "plugin" && rule.peerFolder !== undefined ? [rule.peerFolder] : [],
  );

const mapBindingToOptions = (request: {
  readonly binding: LintCheckBinding;
  readonly settings: Parameters<typeof ruleOptionsOf>[0]["settings"];
}): readonly ReadonlyJsonValue[] => {
  const { checkOptions, edition } = request.binding;
  return checkOptions.kind === "piece"
    ? ruleOptionsOf({ settings: request.settings, edition })
    : createArguments(checkOptions);
};

const readNativeRule = (request: {
  readonly binding: LintCheckBinding;
}): Result<SelectedOxlintRule, RunnerFailure> => {
  const { binding } = request;
  const read = readDocumentFields({ schema: nativeSettingsSchema, document: binding.settings });
  if (read.outcome === "failed") {
    return createPieceFailure({
      pieceRoot: binding.pieceRoot,
      fault: { kind: "settings-refused", fields: read.error },
    });
  }
  const options = mapBindingToOptions({ binding, settings: read.value });
  return { outcome: "ok", value: { kind: "native", id: read.value.rule, options } };
};

const readPluginRule = (request: {
  readonly binding: LintCheckBinding;
}): Result<SelectedOxlintRule, RunnerFailure> => {
  const { binding } = request;
  const { address, pieceRoot } = binding;
  const read = readDocumentFields({ schema: pluginSettingsSchema, document: binding.settings });
  if (read.outcome === "failed") {
    return createPieceFailure({
      pieceRoot,
      fault: { kind: "settings-refused", fields: read.error },
    });
  }
  if (createRuleSetFacts(binding).checks === "pieces") {
    return createPieceFailure({
      pieceRoot,
      fault: { kind: "oxlint-plugin-on-team-check", address },
    });
  }
  const settings = read.value;
  const options = mapBindingToOptions({ binding, settings });
  if (
    settings.rule === "naming-convention" &&
    options.some((option) => typeof option === "object" && option !== null && "types" in option)
  ) {
    return createPieceFailure({
      pieceRoot,
      fault: { kind: "oxlint-naming-options-typed", address },
    });
  }
  const namespace = settings.pluginNamespace;
  return {
    outcome: "ok",
    value: {
      kind: "plugin",
      namespace,
      id: `${namespace}/${settings.rule}`,
      module: path.join({ segments: [pieceRoot, settings.module] }),
      ...(settings.peer === undefined ? {} : { peerFolder: pieceRoot }),
      options,
    },
  };
};

export const readRule = (request: {
  readonly binding: CheckBinding;
}): Result<SelectedOxlintRule, RunnerFailure> => {
  const { binding } = request;
  const { address, pieceRoot, settings } = binding;
  if (binding.engine !== "oxlint") {
    return createPieceFailure({
      pieceRoot,
      fault: { kind: "check-on-another-engine", address, engine: binding.engine, runner: "oxlint" },
    });
  }
  return typeof settings === "object" && settings !== null && "pluginNamespace" in settings
    ? readPluginRule({ binding })
    : readNativeRule({ binding });
};
