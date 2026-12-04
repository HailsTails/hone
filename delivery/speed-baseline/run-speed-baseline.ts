import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { PairsResult } from "./run-speed-pairs.ts";
import type {
  SpeedBaselineArgumentsPort,
  SpeedBaselineMode,
} from "./speed-baseline-arguments-port.ts";
import type { SpeedBaselineConfiguration } from "./speed-baseline-configuration.ts";
import {
  mapPairsRunToSpeedBaselineOutcome,
  type SpeedBaselineOutcome,
} from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import { createSpeedVerdict } from "./speed-verdict.ts";
import type { SideInstall } from "./write-side-install.ts";
import type { CleanUpPhase, SpeedSidesWrite } from "./write-speed-sides.ts";

export type SpeedBaselinePhases = {
  readonly prepare: (request: {
    readonly repo: AbsolutePath;
    readonly mode: SpeedBaselineMode;
    readonly revision: string;
  }) => SpeedSidesWrite;
  readonly measure: (request: {
    readonly repo: AbsolutePath;
    readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
    readonly tree: string;
    readonly baseRevision: string;
    readonly pairCount: number;
  }) => PairsResult;
  readonly cleanUp: CleanUpPhase;
};

export const runSpeedBaseline = (request: {
  readonly ports: { readonly arguments: SpeedBaselineArgumentsPort };
  readonly phases: SpeedBaselinePhases;
  readonly configuration: SpeedBaselineConfiguration;
}): SpeedBaselineOutcome => {
  const read = request.ports.arguments.read();
  if (read.outcome === "failed") return { kind: "usage-refused", refusal: read.error };
  const { repo, mode, targetBaseRevision } = read.value;
  const { phases, configuration } = request;
  const sides = phases.prepare({ repo, mode, revision: configuration.baselineRevision });
  if (sides.written.outcome === "failed") {
    return {
      kind: "unprepared",
      refusal: sides.written.error,
      leftovers: sides.leftovers,
    };
  }
  const { installs, tree, made } = sides.written.value;
  const pairs = phases.measure({
    repo,
    installs,
    tree,
    baseRevision: targetBaseRevision,
    pairCount: configuration.pairCount,
  });
  const removed = phases.cleanUp({ repo, ...made });
  return mapPairsRunToSpeedBaselineOutcome({
    mode,
    repo,
    run: pairs.run,
    allowancePercents: configuration.allowancePercents,
    setUpMilliseconds: pairs.setUpMilliseconds,
    leftovers: [...sides.leftovers, ...pairs.leftovers, ...removed],
    createVerdict: createSpeedVerdict,
  });
};
