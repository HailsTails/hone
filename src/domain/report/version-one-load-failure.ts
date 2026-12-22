import type { RunLoadFailure, RunLoadFailureSource } from "./run-load-failure.ts";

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
      | "runner-missing"
      | "runner-invalid"
      | "runner-failed";
  }
>;

export const mapVersionOneSourceToFailure = (request: {
  readonly source: VersionOneFailureSource;
}): RunLoadFailure => {
  const { source } = request;
  switch (source.kind) {
    case "selection-absent":
      return { context: "shared", failure: { kind: "config-absent", repo: source.repo } };
    case "unknown-discipline":
    case "unknown-clause":
      return { context: "settings", failure: { kind: "unknown-check", address: source.address } };
    case "judgement-clause-selected":
    case "judgement-clause-listed":
      return {
        context: "settings",
        failure: { kind: "review-only-listed", address: source.address },
      };
    case "duplicate-clause":
      return {
        context: "settings",
        failure: {
          kind: "duplicate-check",
          key: "checks",
          address: source.address,
          prefixedAddress: source.prefixedAddress,
        },
      };
    case "runner-missing":
      return { context: "engines", failure: { kind: "engine-missing", engine: source.mechanism } };
    case "runner-invalid":
      return {
        context: "engines",
        failure: { kind: "engine-invalid", engine: source.mechanism, detail: source.detail },
      };
    case "runner-failed":
      return {
        context: "engines",
        failure: { kind: "engine-failed", engine: source.mechanism, failures: source.failures },
      };
  }
};
