import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { SpeedMeasure } from "./speed-samples.ts";

export type SpeedBaselineMode = "compare" | "calibrate";

export type SpeedMeasurement =
  | {
      readonly mode: "compare";
      readonly allowancePercents: Readonly<Record<SpeedMeasure, number>>;
    }
  | { readonly mode: "calibrate" };

export type SpeedBaselineArguments = {
  readonly repo: AbsolutePath;
  readonly targetBaseRevision: string;
  readonly baselineRevision: string;
  readonly sampleSettings: RepoPath;
  readonly measurement: SpeedMeasurement;
};

export type SpeedBaselineUsageRefusal = {
  readonly kind: "usage-refused";
  readonly detail: string;
  readonly usage: string;
};

export type SpeedBaselineArgumentsPort = {
  readonly read: () => Result<SpeedBaselineArguments, SpeedBaselineUsageRefusal>;
};
