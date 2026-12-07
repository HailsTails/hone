import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { Leftover, PreparationFailure } from "./speed-baseline-outcome.ts";
import type { SpeedBaselinePorts } from "./speed-baseline-ports.ts";
import type { TargetTreePort } from "./target-tree-port.ts";

export type TargetTree = {
  readonly tree: Result<string, PreparationFailure>;
  readonly leftovers: readonly Leftover[];
};

export type TargetTreeReadPorts = Pick<SpeedBaselinePorts, "temporaryFolders" | "directories"> & {
  readonly trees: Pick<TargetTreePort, "read">;
};

export const readTargetTree = (request: {
  readonly ports: TargetTreeReadPorts;
  readonly repo: AbsolutePath;
  readonly excluded: readonly string[];
}): TargetTree => {
  const { ports, repo } = request;
  const directory = ports.temporaryFolders.write({ place: "target-index", outside: repo });
  if (directory.outcome === "failed") return { tree: directory, leftovers: [] };
  const tree = ports.trees.read({
    repo,
    indexDirectory: directory.value,
    excluded: request.excluded,
  });
  const removed = ports.directories.remove({ directory: directory.value });
  return { tree, leftovers: removed.outcome === "failed" ? [removed.error] : [] };
};
