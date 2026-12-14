import type { RecordsChange } from "../../domain/records/debt/records-change.ts";
import type { ProjectionStep } from "../../domain/runner/projection-step.ts";
import {
  type VersionTwoProjectInput,
  versionTwoProjectedOf,
} from "./version-two-project-command.ts";

export const projectAfterRecords = async (
  request: VersionTwoProjectInput & { readonly change: RecordsChange },
): Promise<ProjectionStep> => {
  if (request.change === "unchanged") return { step: "not-needed" };
  const projected = await versionTwoProjectedOf(request);
  return projected.outcome === "failed"
    ? { step: "failed", failure: projected.error }
    : { step: "projected", writes: projected.value };
};
