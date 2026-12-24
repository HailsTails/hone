import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { EngineId } from "../../src/domain/rule-set/identifier-types.ts";
import type { OxlintLaunchPort } from "./oxlint-launch-port.ts";
import { runSpeedSample, type SampleStages } from "./run-speed-sample.ts";
import type { SampleEngines } from "./sample-settings-port.ts";
import type { LaunchCountFailure, Leftover, OxlintLaunches } from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import type { SideInstall } from "./write-side-install.ts";

export type LaunchCounts = {
  readonly launches: Result<OxlintLaunches, LaunchCountFailure>;
  readonly leftovers: readonly Leftover[];
};

export type LaunchCountStages = SampleStages & {
  readonly countLaunches: OxlintLaunchPort["count"];
};

type LaunchCountRequest = {
  readonly stages: LaunchCountStages;
  readonly repo: AbsolutePath;
  readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
  readonly trees: Readonly<Record<SpeedSide, string>>;
  readonly baseRevision: string;
  readonly sampleIndex: number;
  readonly engines: SampleEngines;
};

const OXLINT: EngineId = "oxlint";

type SideCount = {
  readonly launches: Result<number, LaunchCountFailure>;
  readonly leftovers: readonly Leftover[];
};

const countSideLaunches = (
  request: LaunchCountRequest & { readonly side: SpeedSide },
): SideCount => {
  const { stages, side } = request;
  const sample = runSpeedSample({
    stages,
    check: (checked) =>
      stages.countLaunches({
        temporaryFolder: checked.temporaryFolder,
        command: checked.command,
        repo: checked.copy,
        baseRevision: checked.baseRevision,
      }),
    repo: request.repo,
    side,
    sampleIndex: request.sampleIndex,
    install: request.installs[side],
    tree: request.trees[side],
    baseRevision: request.baseRevision,
  });
  switch (sample.kind) {
    case "unprepared":
      return {
        launches: { outcome: "failed", error: { kind: "unprepared", refusal: sample.refusal } },
        leftovers: sample.leftovers,
      };
    case "check-failed":
      return {
        launches: {
          outcome: "failed",
          error: { kind: "uncounted", side, failure: sample.failure },
        },
        leftovers: sample.leftovers,
      };
    case "measured":
      return { launches: { outcome: "ok", value: sample.value }, leftovers: sample.leftovers };
  }
};

export const countOxlintLaunches = (request: LaunchCountRequest): LaunchCounts => {
  if (!request.engines.includes(OXLINT)) {
    return { launches: { outcome: "ok", value: { counted: "not-applicable" } }, leftovers: [] };
  }
  const baseline = countSideLaunches({ ...request, side: "baseline" });
  if (baseline.launches.outcome === "failed") {
    return { launches: baseline.launches, leftovers: baseline.leftovers };
  }
  const head = countSideLaunches({ ...request, side: "head" });
  const leftovers = [...baseline.leftovers, ...head.leftovers];
  return head.launches.outcome === "failed"
    ? { launches: head.launches, leftovers }
    : {
        launches: {
          outcome: "ok",
          value: {
            counted: "counted",
            launches: { baseline: baseline.launches.value, head: head.launches.value },
          },
        },
        leftovers,
      };
};
