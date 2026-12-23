import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import type { Leftover } from "./speed-baseline-outcome.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";
import type { WrittenSample } from "./write-sample.ts";

export type PlacedSample = Exclude<WrittenSample, { readonly kind: "unplaced" }>;

type SampleRemovalPorts = {
  readonly copies: Pick<TargetCopyPort, "remove">;
  readonly directories: DirectoryRemovalPort;
};

export const removeTargetCopy = (request: {
  readonly ports: SampleRemovalPorts;
  readonly repo: AbsolutePath;
  readonly copy: AbsolutePath;
}): readonly Leftover[] => {
  const unregistered = request.ports.copies.remove({ repo: request.repo, directory: request.copy });
  if (unregistered.outcome === "failed") return [unregistered.error];
  const removed = request.ports.directories.remove({ directory: request.copy });
  return removed.outcome === "failed" ? [removed.error] : [];
};

export const removeSample = (request: {
  readonly ports: SampleRemovalPorts;
  readonly repo: AbsolutePath;
  readonly sample: PlacedSample;
}): readonly Leftover[] => {
  const { ports, repo, sample } = request;
  const copyLeftovers = removeTargetCopy({ ports, repo, copy: sample.copy });
  if (sample.kind === "unwritten") return copyLeftovers;
  const removed = ports.directories.remove({ directory: sample.temporaryFolder });
  return removed.outcome === "failed" ? [...copyLeftovers, removed.error] : copyLeftovers;
};
