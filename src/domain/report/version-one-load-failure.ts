import type { EngineId } from "../rule-set/identifier-types.ts";
import type { EngineNaming, RunLoadFailure, RunLoadFailureSource } from "./run-load-failure.ts";

const nameEngine = (name: EngineId): EngineNaming => ({ named: "engine", engine: { name } });

export type VersionOneFailureSource = Extract<
  RunLoadFailureSource,
  {
    readonly kind:
      | "selection-absent"
      | "unknown-discipline"
      | "unknown-clause"
      | "judgement-clause-selected"
      | "judgement-clause-listed"
      | "duplicate-clause"
      | "mechanism-not-allowed"
      | "runner-missing"
      | "runner-invalid"
      | "runner-failed"
      | "piece-missing";
  }
>;

export const mapVersionOneSourceToFailure = (request: {
  readonly source: VersionOneFailureSource;
}): RunLoadFailure => {
  const { source } = request;
  switch (source.kind) {
    case "selection-absent":
      return { kind: "config-absent", repo: source.repo };
    case "unknown-discipline":
    case "unknown-clause":
      return { kind: "unknown-check", check: source.address };
    case "judgement-clause-selected":
    case "judgement-clause-listed":
      return { kind: "review-only-listed", check: source.address };
    case "duplicate-clause":
      return {
        kind: "duplicate-check",
        key: "checks",
        check: source.address,
        prefixedCheck: source.prefixedAddress,
      };
    case "mechanism-not-allowed":
      return {
        kind: "engine-not-allowed",
        check: source.address,
        engine: source.mechanism,
        allowed: { stated: "by-rule-set" },
      };
    case "runner-missing":
      return {
        kind: "engine-missing",
        engine: nameEngine(source.mechanism),
      };
    case "runner-invalid":
      return {
        kind: "engine-invalid",
        engine: nameEngine(source.mechanism),
        detail: source.detail,
      };
    case "runner-failed":
      return {
        kind: "engine-failed",
        engine: nameEngine(source.mechanism),
        failure: source.failure,
      };
    case "piece-missing":
      return {
        kind: "check-missing",
        check: source.address,
        engine: nameEngine(source.mechanism),
      };
  }
};
