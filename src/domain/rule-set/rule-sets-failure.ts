import type { SharedCheck } from "../language-layer/rule-sets-in-effect.ts";
import type { RuleSetFault } from "./rule-set-fault.ts";

export type RuleSetLayoutFailure =
  | { readonly kind: "rule-set-invalid"; readonly path: string; readonly fault: RuleSetFault }
  | { readonly kind: "rule-set-not-upgraded"; readonly path: string };

export type RuleSetsFailure =
  | RuleSetLayoutFailure
  | { readonly kind: "unknown-rule-set"; readonly name: string }
  | {
      readonly kind: "rule-set-half-upgraded";
      readonly path: string;
      readonly files: readonly string[];
    }
  | SharedCheck;
