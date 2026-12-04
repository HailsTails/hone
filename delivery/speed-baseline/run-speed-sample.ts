import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { HoneCheckFailure } from "./hone-check-port.ts";
import type { Leftover, PreparationRefusal } from "./speed-baseline-outcome.ts";
import type { SampleTimes, SpeedSide } from "./speed-samples.ts";
import type { WrittenSample } from "./write-sample.ts";
import type { SideInstall } from "./write-side-install.ts";

export type SampleRun =
  | {
      readonly kind: "measured";
      readonly times: SampleTimes;
      readonly setUpMilliseconds: number;
      readonly leftovers: readonly Leftover[];
    }
  | {
      readonly kind: "check-failed";
      readonly failure: HoneCheckFailure;
      readonly leftovers: readonly Leftover[];
    }
  | {
      readonly kind: "unprepared";
      readonly refusal: PreparationRefusal;
      readonly leftovers: readonly Leftover[];
    };

export type SampleStages = {
  readonly writeSample: (request: {
    readonly repo: AbsolutePath;
    readonly side: SpeedSide;
    readonly sampleIndex: number;
    readonly install: SideInstall;
    readonly tree: string;
  }) => WrittenSample;
  readonly runTimedChecks: (request: {
    readonly temporaryFolder: AbsolutePath;
    readonly command: AbsolutePath;
    readonly copy: AbsolutePath;
    readonly baseRevision: string;
  }) => Result<SampleTimes, HoneCheckFailure>;
  readonly removeSample: (request: {
    readonly repo: AbsolutePath;
    readonly copy: AbsolutePath;
  }) => readonly Leftover[];
};

export const runSpeedSample = (request: {
  readonly stages: SampleStages;
  readonly repo: AbsolutePath;
  readonly side: SpeedSide;
  readonly sampleIndex: number;
  readonly install: SideInstall;
  readonly tree: string;
  readonly baseRevision: string;
}): SampleRun => {
  const { stages, repo } = request;
  const sample = stages.writeSample({
    repo,
    side: request.side,
    sampleIndex: request.sampleIndex,
    install: request.install,
    tree: request.tree,
  });
  if (sample.kind === "unplaced") {
    return { kind: "unprepared", refusal: sample.refusal, leftovers: [] };
  }
  if (sample.kind === "unwritten") {
    const leftovers = stages.removeSample({ repo, copy: sample.copy });
    return { kind: "unprepared", refusal: sample.refusal, leftovers };
  }
  const times = stages.runTimedChecks({
    temporaryFolder: sample.temporaryFolder,
    command: request.install.command,
    copy: sample.copy,
    baseRevision: request.baseRevision,
  });
  const leftovers = stages.removeSample({ repo, copy: sample.copy });
  return times.outcome === "failed"
    ? { kind: "check-failed", failure: times.error, leftovers }
    : {
        kind: "measured",
        times: times.value,
        setUpMilliseconds: sample.setUpMilliseconds,
        leftovers,
      };
};
