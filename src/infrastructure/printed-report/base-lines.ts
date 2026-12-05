import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";

export const mapResolvedBaseToLines = (request: {
  readonly base: ResolvedBase;
}): readonly string[] => {
  const { base } = request;
  if (base.measured === "no") {
    return [];
  }
  switch (base.provenance) {
    case "branch-point":
      return [`base: ${base.commit} (branch point with ${base.target})`];
    case "in-history":
      return [];
  }
};
