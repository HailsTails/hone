import type { FieldRefused } from "../json-values/field-refused.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { UnconvertedText } from "../report/unconverted-text.ts";
import type { EngineId, RuleSetName } from "../rule-set/identifier-types.ts";
import type { PieceDeclarationFault } from "../rule-set/piece-declaration-fault.ts";
import type { SettingDeclarationRefused } from "../settings/check-settings/check-setting-refusal.ts";
import type { WalkerPieceFault } from "./walker-piece-fault.ts";

export type PluginModuleFault =
  | { readonly kind: "plugin-unloadable"; readonly path: string; readonly detail: string }
  | {
      readonly kind: "plugin-invalid";
      readonly path: string;
      readonly fields: readonly FieldRefused[];
    };

export type PieceSettingsRefused = {
  readonly kind: "settings-refused";
  readonly fields: readonly FieldRefused[];
};

export type NamespaceReserved = {
  readonly kind: "namespace-reserved";
  readonly namespace: string;
};

export type NamespaceUnowned =
  | {
      readonly kind: "namespace-held-by-hone";
      readonly namespace: string;
      readonly ruleSet: RuleSetName;
      readonly prefix: string;
    }
  | {
      readonly kind: "namespace-not-owned";
      readonly namespace: string;
      readonly ruleSet: RuleSetName;
      readonly prefix: string;
    };

export type PieceFault =
  | PieceDeclarationFault
  | { readonly kind: "piece-text"; readonly text: string }
  | ParserText<"json">
  | UnconvertedText
  | SettingDeclarationRefused
  | PluginModuleFault
  | PieceSettingsRefused
  | NamespaceUnowned
  | WalkerPieceFault
  | {
      readonly kind: "check-on-another-engine";
      readonly address: string;
      readonly engine: EngineId;
      readonly runner: EngineId;
    }
  | { readonly kind: "oxlint-plugin-on-team-check"; readonly address: string }
  | { readonly kind: "oxlint-naming-options-typed"; readonly address: string }
  | {
      readonly kind: "oxlint-rule-reads-no-types";
      readonly rule: string;
      readonly untyped: readonly string[];
    }
  | { readonly kind: "root-not-absolute" }
  | { readonly kind: "on-another-root" }
  | NamespaceReserved
  | {
      readonly kind: "rule-selected-twice";
      readonly namespace: string;
      readonly rule: string;
    }
  | { readonly kind: "piece-rule-missing"; readonly rule: string }
  | { readonly kind: "rule-missing"; readonly reuses: string; readonly rule: string }
  | { readonly kind: "source-unread"; readonly reuses: string; readonly rule: string }
  | { readonly kind: "rule-needs-types"; readonly reuses: string; readonly rule: string };
