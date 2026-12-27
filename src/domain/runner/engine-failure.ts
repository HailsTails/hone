import type { EngineId } from "../rule-set/identifier-types.ts";
import type { RunnerFailures } from "./runner-failure-types.ts";
import type { RunnerModuleFault } from "./runner-module-fault.ts";

export type EngineFailure =
  | { readonly kind: "engine-missing"; readonly engine: EngineId }
  | { readonly kind: "check-missing"; readonly address: string; readonly engine: EngineId }
  | {
      readonly kind: "engine-invalid";
      readonly engine: EngineId;
      readonly fault: RunnerModuleFault;
    }
  | {
      readonly kind: "engine-failed";
      readonly engine: EngineId;
      readonly failures: RunnerFailures;
    };
