import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { LoadFailure } from "../report/load-failure.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { TeamRuleSetFault } from "../rule-set/team-rule-set-fault.ts";
import type { EngineFailure } from "./engine-failure.ts";
import type { RunnerFailures } from "./runner-failure.ts";

export type ConformanceSetupProblem =
  | { readonly kind: "address-invalid"; readonly check: CheckAddressText }
  | { readonly kind: "file-invalid"; readonly file: string }
  | { readonly kind: "rule-set-invalid"; readonly fault: TeamRuleSetFault }
  | {
      readonly kind: "check-missing";
      readonly failure: Extract<EngineFailure, { readonly kind: "check-missing" }>;
    }
  | { readonly kind: "rule-set-unloadable"; readonly failure: LoadFailure }
  | { readonly kind: "runner-unloadable"; readonly failure: LoadFailure }
  | {
      readonly kind: "runner-refused";
      readonly engine: EngineId;
      readonly failures: RunnerFailures;
    };
