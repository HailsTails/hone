import type { CommandLineFailure } from "../command-line/command-line-failure.ts";
import type { FileReadFailure } from "../content-files/content-file-failure.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { TeamRuleSetFault } from "../rule-set/team-rule-set-fault.ts";
import type { EngineFailure } from "./engine-failure.ts";
import type { RunnerFailures } from "./runner-failure.ts";

type InstallRootUnresolvable = Extract<
  CommandLineFailure,
  { readonly kind: "install-root-unresolvable" }
>;

export type ConformanceSetupProblem =
  | { readonly kind: "address-invalid"; readonly check: CheckAddressText }
  | { readonly kind: "file-invalid"; readonly file: string }
  | { readonly kind: "rule-set-invalid"; readonly fault: TeamRuleSetFault }
  | {
      readonly kind: "check-missing";
      readonly failure: Extract<EngineFailure, { readonly kind: "check-missing" }>;
    }
  | {
      readonly kind: "rule-set-unloadable";
      readonly failure: FileReadFailure | EngineFailure | InstallRootUnresolvable;
    }
  | {
      readonly kind: "runner-unloadable";
      readonly failure: EngineFailure | InstallRootUnresolvable;
    }
  | {
      readonly kind: "runner-refused";
      readonly engine: EngineId;
      readonly failures: RunnerFailures;
    };
