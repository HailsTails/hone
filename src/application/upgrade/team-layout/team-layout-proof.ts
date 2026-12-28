import type { VersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { UpgradeReadFailure } from "../../../domain/report/upgrade/upgrade-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofCarriedOver, ProofRefusal } from "../../ports/upgrade/proof-outcome.ts";
import type { UpgradeStop } from "../../ports/upgrade/upgrade-stop.ts";
import {
  type ProofQueries,
  type ProofWrites,
  restoredAfterRefusal,
  rolledBackWrites,
  writtenProofFiles,
} from "../proof-writes/proof-writes.ts";
import { placedFilesOf } from "../proof/upgrade-proof.ts";
import type { TeamLayoutPlan } from "./team-layout-plan.ts";

export type TeamLayoutProofRequest = {
  readonly queries: ProofQueries;
  readonly effects: ProofEffects;
  readonly repoRoot: AbsolutePath;
  readonly plan: TeamLayoutPlan;
  readonly readVersionOneAfterWriting: () => Result<VersionOneContent, UpgradeReadFailure>;
  readonly runProof: (
    versionOne: VersionOneContent,
  ) => Promise<Result<ProofCarriedOver, ProofRefusal>>;
};

const refused = (failure: ProofRefusal): Result<never, UpgradeStop> => ({
  outcome: "failed",
  error: { stopped: "refused", failure },
});

const writtenLayoutOf = (request: TeamLayoutProofRequest): Result<ProofWrites, ProofRefusal> => {
  const placed = placedFilesOf({
    queries: request.queries,
    repoRoot: request.repoRoot,
    files: request.plan.files,
  });
  if (placed.outcome === "failed") {
    return placed;
  }
  const written = writtenProofFiles({
    queries: request.queries,
    effects: request.effects,
    files: placed.value,
    replacements: [],
  });
  return written.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "write-refused", ...written.error, removedByVersionOne: [] },
      }
    : written;
};

export const runTeamLayoutProof = async (
  request: TeamLayoutProofRequest,
): Promise<Result<ProofCarriedOver, UpgradeStop>> => {
  const writes = writtenLayoutOf(request);
  if (writes.outcome === "failed") {
    return refused(writes.error);
  }
  const versionOne = request.readVersionOneAfterWriting();
  if (versionOne.outcome === "failed") {
    return refused({
      kind: "team-layout-unreadable",
      namesFiles: request.plan.namesFiles,
      failure: versionOne.error,
      unrestored: rolledBackWrites({ effects: request.effects, writes: writes.value }),
      removedByVersionOne: [],
    });
  }
  const carried = await request.runProof(versionOne.value);
  return carried.outcome === "failed"
    ? refused(
        restoredAfterRefusal({
          effects: request.effects,
          writes: writes.value,
          refusal: carried.error,
        }),
      )
    : {
        outcome: "ok",
        value: {
          ...carried.value,
          written: [...request.plan.files.map(({ file }) => file), ...carried.value.written],
        },
      };
};
