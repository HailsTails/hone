import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { LaunchCounts } from "./count-oxlint-launches.ts";
import type { PairsResult } from "./run-speed-pairs.ts";
import type {
  SpeedBaselineArgumentsPort,
  SpeedBaselineMode,
} from "./speed-baseline-arguments-port.ts";
import {
  mapLaunchCountFailureToOutcome,
  mapPairsRunToSpeedBaselineOutcome,
  type SpeedBaselineOutcome,
} from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import { createSpeedVerdict } from "./speed-verdict.ts";
import type { SideInstall } from "./write-side-install.ts";
import type { SideSample } from "./write-side-tree.ts";
import type { CleanUpPhase, SpeedSidesWrite } from "./write-speed-sides.ts";

export type SpeedBaselinePhases = {
  readonly prepare: (request: {
    readonly repo: AbsolutePath;
    readonly mode: SpeedBaselineMode;
    readonly revision: string;
    readonly sample: SideSample;
  }) => SpeedSidesWrite;
  readonly measure: (request: {
    readonly repo: AbsolutePath;
    readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
    readonly trees: Readonly<Record<SpeedSide, string>>;
    readonly baseRevision: string;
    readonly pairCount: number;
  }) => PairsResult;
  readonly count: (request: {
    readonly repo: AbsolutePath;
    readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
    readonly trees: Readonly<Record<SpeedSide, string>>;
    readonly baseRevision: string;
    readonly sampleIndex: number;
  }) => LaunchCounts;
  readonly cleanUp: CleanUpPhase;
};

export const runSpeedBaseline = (request: {
  readonly ports: { readonly arguments: SpeedBaselineArgumentsPort };
  readonly phases: SpeedBaselinePhases;
  readonly pairCount: number;
}): SpeedBaselineOutcome => {
  const read = request.ports.arguments.read();
  if (read.outcome === "failed") return { kind: "usage-refused", refusal: read.error };
  const { repo, measurement, targetBaseRevision } = read.value;
  const { phases } = request;
  const sides = phases.prepare({
    repo,
    mode: measurement.mode,
    revision: read.value.baselineRevision,
    sample: { baseRevision: targetBaseRevision, settings: read.value.sampleSettings },
  });
  if (sides.written.outcome === "failed") {
    return {
      kind: "unprepared",
      refusal: sides.written.error,
      leftovers: sides.leftovers,
    };
  }
  const { installs, trees, made } = sides.written.value;
  const counted = phases.count({
    repo,
    installs,
    trees,
    baseRevision: targetBaseRevision,
    sampleIndex: request.pairCount,
  });
  if (counted.launches.outcome === "failed") {
    const removed = phases.cleanUp({ repo, ...made });
    return mapLaunchCountFailureToOutcome({
      failure: counted.launches.error,
      leftovers: [...sides.leftovers, ...counted.leftovers, ...removed],
    });
  }
  const pairs = phases.measure({
    repo,
    installs,
    trees,
    baseRevision: targetBaseRevision,
    pairCount: request.pairCount,
  });
  const removed = phases.cleanUp({ repo, ...made });
  return mapPairsRunToSpeedBaselineOutcome({
    measurement,
    repo,
    run: pairs.run,
    setUpMilliseconds: pairs.setUpMilliseconds,
    launches: counted.launches.value,
    leftovers: [...sides.leftovers, ...counted.leftovers, ...pairs.leftovers, ...removed],
    createVerdict: createSpeedVerdict,
  });
};
