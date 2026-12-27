import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { RefusedRecord } from "./hone-record.ts";

export const mapRefusedToHeldIn = (request: {
  readonly refused: readonly RefusedRecord[];
  readonly file: RepoPath;
}): readonly RefusedRecord[] =>
  request.refused.filter(
    ({ place, refusals }) =>
      place.file === request.file ||
      refusals.some(
        (refusal) => refusal.kind === "misplaced" && refusal.belongsIn === request.file,
      ),
  );
