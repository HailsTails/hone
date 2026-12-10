import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { OxlintLaunchPort } from "./oxlint-launch-port.ts";
import type { SampleStages } from "./run-speed-sample.ts";
import type { LaunchCountFailure, Leftover } from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import type { SideInstall } from "./write-side-install.ts";

export type LaunchCounts = {
  readonly launches: Result<Readonly<Record<SpeedSide, number>>, LaunchCountFailure>;
  readonly leftovers: readonly Leftover[];
};

export type LaunchCountStages = Pick<SampleStages, "writeSample" | "removeSample"> & {
  readonly countLaunches: OxlintLaunchPort["count"];
};

type LaunchCountRequest = {
  readonly stages: LaunchCountStages;
  readonly repo: AbsolutePath;
  readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
  readonly trees: Readonly<Record<SpeedSide, string>>;
  readonly baseRevision: string;
  readonly sampleIndex: number;
};

type SideCount = {
  readonly launches: Result<number, LaunchCountFailure>;
  readonly leftovers: readonly Leftover[];
};

const countSideLaunches = (
  request: LaunchCountRequest & { readonly side: SpeedSide },
): SideCount => {
  const { stages, repo, side } = request;
  const install = request.installs[side];
  const sample = stages.writeSample({
    repo,
    side,
    sampleIndex: request.sampleIndex,
    install,
    tree: request.trees[side],
  });
  if (sample.kind === "unplaced") {
    return {
      launches: { outcome: "failed", error: { kind: "unprepared", refusal: sample.refusal } },
      leftovers: [],
    };
  }
  if (sample.kind === "unwritten") {
    return {
      launches: { outcome: "failed", error: { kind: "unprepared", refusal: sample.refusal } },
      leftovers: stages.removeSample({ repo, copy: sample.copy }),
    };
  }
  const launches = stages.countLaunches({
    temporaryFolder: sample.temporaryFolder,
    command: install.command,
    repo: sample.copy,
    baseRevision: request.baseRevision,
  });
  const leftovers = stages.removeSample({ repo, copy: sample.copy });
  return launches.outcome === "failed"
    ? {
        launches: {
          outcome: "failed",
          error: { kind: "uncounted", side, failure: launches.error },
        },
        leftovers,
      }
    : { launches, leftovers };
};

export const countOxlintLaunches = (request: LaunchCountRequest): LaunchCounts => {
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
          value: { baseline: baseline.launches.value, head: head.launches.value },
        },
        leftovers,
      };
};
