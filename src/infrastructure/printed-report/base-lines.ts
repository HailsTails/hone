import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import { TARGET_OPTION } from "../command-line/arguments/command-line.ts";

export const mapResolvedBaseToLines = (request: {
  readonly base: ResolvedBase;
}): readonly string[] => {
  const { base } = request;
  if (base.measured === "no") {
    return [];
  }
  switch (base.provenance) {
    case "branch-point":
      return [`base: ${base.changesSince} (branch point with ${base.target})`];
    case "outside-history":
      return [
        `base: ${base.recordsAt} (${base.revision} is outside this branch's history; ${TARGET_OPTION.name} ${base.revision} measures from the branch point)`,
      ];
    case "in-history":
      return [];
  }
};
