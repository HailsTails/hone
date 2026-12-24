import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { HoneCheckFailure } from "./hone-check-port.ts";
import type { PlacedSample } from "./remove-sample.ts";
import type { Leftover, PreparationRefusal } from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import type { WrittenSample } from "./write-sample.ts";
import type { SideInstall } from "./write-side-install.ts";

export type SampleRun<Value> =
  | {
      readonly kind: "measured";
      readonly value: Value;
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

export type SampleCheck<Value> = (request: {
  readonly temporaryFolder: AbsolutePath;
  readonly command: AbsolutePath;
  readonly copy: AbsolutePath;
  readonly baseRevision: string;
}) => Result<Value, HoneCheckFailure>;

export type SampleStages = {
  readonly writeSample: (request: {
    readonly repo: AbsolutePath;
    readonly side: SpeedSide;
    readonly sampleIndex: number;
    readonly install: SideInstall;
    readonly tree: string;
  }) => WrittenSample;
  readonly removeSample: (request: {
    readonly repo: AbsolutePath;
    readonly sample: PlacedSample;
  }) => readonly Leftover[];
};

export const runSpeedSample = <Value>(request: {
  readonly stages: SampleStages;
  readonly check: SampleCheck<Value>;
  readonly repo: AbsolutePath;
  readonly side: SpeedSide;
  readonly sampleIndex: number;
  readonly install: SideInstall;
  readonly tree: string;
  readonly baseRevision: string;
}): SampleRun<Value> => {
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
    const leftovers = stages.removeSample({ repo, sample });
    return { kind: "unprepared", refusal: sample.refusal, leftovers };
  }
  const checked = request.check({
    temporaryFolder: sample.temporaryFolder,
    command: request.install.command,
    copy: sample.copy,
    baseRevision: request.baseRevision,
  });
  const leftovers = stages.removeSample({ repo, sample });
  return checked.outcome === "failed"
    ? { kind: "check-failed", failure: checked.error, leftovers }
    : {
        kind: "measured",
        value: checked.value,
        setUpMilliseconds: sample.setUpMilliseconds,
        leftovers,
      };
};
