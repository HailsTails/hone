import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { TargetTree } from "./read-target-tree.ts";
import type { Leftover, PreparationRefusal } from "./speed-baseline-outcome.ts";
import type { SpeedSide } from "./speed-samples.ts";
import type { SideInstall } from "./write-side-install.ts";
import type { SideSample } from "./write-side-tree.ts";

export type SideTrees = {
  readonly trees: Result<Readonly<Record<SpeedSide, string>>, PreparationRefusal>;
  readonly leftovers: readonly Leftover[];
};

export type WriteSideTreeStage = (request: {
  readonly install: SideInstall;
  readonly root: AbsolutePath;
  readonly sample: SideSample;
}) => TargetTree;

export const writeSideTrees = (request: {
  readonly writeSideTree: WriteSideTreeStage;
  readonly installs: Readonly<Record<SpeedSide, SideInstall>>;
  readonly roots: Readonly<Record<SpeedSide, AbsolutePath>>;
  readonly sample: SideSample;
}): SideTrees => {
  const { installs, roots, sample } = request;
  const baseline = request.writeSideTree({
    install: installs.baseline,
    root: roots.baseline,
    sample,
  });
  if (baseline.tree.outcome === "failed") {
    return {
      trees: { outcome: "failed", error: { side: "baseline", failure: baseline.tree.error } },
      leftovers: baseline.leftovers,
    };
  }
  const head = request.writeSideTree({
    install: installs.head,
    root: roots.head,
    sample,
  });
  const leftovers = [...baseline.leftovers, ...head.leftovers];
  return head.tree.outcome === "failed"
    ? {
        trees: { outcome: "failed", error: { side: "head", failure: head.tree.error } },
        leftovers,
      }
    : {
        trees: { outcome: "ok", value: { baseline: baseline.tree.value, head: head.tree.value } },
        leftovers,
      };
};
