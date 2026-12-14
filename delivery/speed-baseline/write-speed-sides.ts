import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { ADOPTION_FILE_PATHSPECS } from "./adoption-files.ts";
import type { TargetTree } from "./read-target-tree.ts";
import type { SpeedBaselineMode } from "./speed-baseline-arguments-port.ts";
import type { Leftover, PreparationRefusal } from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import type { SideInstall } from "./write-side-install.ts";
import type { SideInstalls } from "./write-side-installs.ts";
import type { SideSample } from "./write-side-tree.ts";
import type { SideTrees } from "./write-side-trees.ts";
import type { PackedSide, Tarballs } from "./write-tarballs.ts";

export type SpeedSidesMade = {
  readonly installs: readonly AbsolutePath[];
  readonly checkouts: readonly AbsolutePath[];
};

export type CleanUpPhase = (
  request: SpeedSidesMade & { readonly repo: AbsolutePath },
) => readonly Leftover[];

export type WriteSpeedSidesStages = {
  readonly readTargetTree: (request: {
    readonly repo: AbsolutePath;
    readonly excluded: readonly string[];
  }) => TargetTree;
  readonly writeTarballs: (request: {
    readonly revision: string;
    readonly headRoot: AbsolutePath;
    readonly mode: SpeedBaselineMode;
  }) => Tarballs;
  readonly writeSideInstalls: (request: {
    readonly repo: AbsolutePath;
    readonly tarballs: Readonly<Record<SpeedSide, AbsolutePath>>;
    readonly tree: string;
  }) => SideInstalls;
  readonly writeSideTrees: (request: {
    readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
    readonly roots: Readonly<Record<SpeedSide, AbsolutePath>>;
    readonly sample: SideSample;
  }) => SideTrees;
  readonly cleanUp: CleanUpPhase;
};

export type WrittenSpeedSides = {
  readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
  readonly trees: Readonly<Record<SpeedSide, string>>;
  readonly made: SpeedSidesMade;
};

export type SpeedSidesWrite = {
  readonly written: Result<WrittenSpeedSides, PreparationRefusal>;
  readonly leftovers: readonly Leftover[];
};

type WriteSpeedSidesRequest = {
  readonly stages: WriteSpeedSidesStages;
  readonly repo: AbsolutePath;
  readonly mode: SpeedBaselineMode;
  readonly revision: string;
  readonly sample: SideSample;
  readonly headRoot: AbsolutePath;
};

const writeRecordedSides = (
  request: WriteSpeedSidesRequest & {
    readonly packed: Readonly<Record<SpeedSide, PackedSide>>;
    readonly made: SpeedSidesMade;
    readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
  },
): SpeedSidesWrite => {
  const { stages, repo, packed, made } = request;
  const recorded = stages.writeSideTrees({
    installs: request.installs,
    roots: { baseline: packed.baseline.root, head: packed.head.root },
    sample: request.sample,
  });
  return recorded.trees.outcome === "failed"
    ? {
        written: recorded.trees,
        leftovers: [...recorded.leftovers, ...stages.cleanUp({ repo, ...made })],
      }
    : {
        written: {
          outcome: "ok",
          value: { installs: request.installs, trees: recorded.trees.value, made },
        },
        leftovers: recorded.leftovers,
      };
};

const writePackedSides = (
  request: WriteSpeedSidesRequest & { readonly tree: string },
): SpeedSidesWrite => {
  const { stages, repo } = request;
  const written = stages.writeTarballs({
    revision: request.revision,
    headRoot: request.headRoot,
    mode: request.mode,
  });
  if (written.tarballs.outcome === "failed") {
    const leftovers = stages.cleanUp({ repo, installs: [], checkouts: written.checkouts });
    return { written: { outcome: "failed", error: written.tarballs.error }, leftovers };
  }
  const packed = written.tarballs.value;
  const installed = stages.writeSideInstalls({
    repo,
    tarballs: { baseline: packed.baseline.tarball, head: packed.head.tarball },
    tree: request.tree,
  });
  const made = { installs: installed.directories, checkouts: written.checkouts };
  return installed.installs.outcome === "failed"
    ? {
        written: { outcome: "failed", error: installed.installs.error },
        leftovers: stages.cleanUp({ repo, ...made }),
      }
    : writeRecordedSides({ ...request, packed, made, installs: installed.installs.value });
};

export const writeSpeedSides = (request: WriteSpeedSidesRequest): SpeedSidesWrite => {
  const { stages, repo } = request;
  const target = stages.readTargetTree({ repo, excluded: ADOPTION_FILE_PATHSPECS });
  if (target.tree.outcome === "failed") {
    return {
      written: { outcome: "failed", error: { side: "target", failure: target.tree.error } },
      leftovers: target.leftovers,
    };
  }
  const installed = writePackedSides({ ...request, tree: target.tree.value });
  return { ...installed, leftovers: [...target.leftovers, ...installed.leftovers] };
};
