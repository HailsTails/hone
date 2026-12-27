import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createConventionReaders } from "../../../../../domain/settings/checks-reading-convention.ts";
import type { GeneratedFiles } from "../../../../../domain/settings/conventions.ts";
import { mapPairToGeneratedScope } from "../../../../../domain/settings/generated.ts";
import type { ProjectionRule } from "./oxlint-projection.ts";

export type TypeReach = "reads-types" | "reads-no-types" | "generated";

export type MapPairToTypeReach = (request: {
  readonly entry: ProjectionRule;
  readonly file: RepoPath;
}) => TypeReach;

export const createTypeReach = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly generated: readonly GeneratedFiles[];
}): MapPairToTypeReach => {
  const { generated } = request;
  const readers = createConventionReaders({
    convention: "generated",
    checks: request.rules.map(({ binding }) => binding),
  });
  return ({ entry, file }) => {
    if (entry.rule.kind !== "typed") return "reads-no-types";
    const scope = mapPairToGeneratedScope({
      readers,
      generated,
      check: entry.binding.address,
      file,
    });
    return scope === "generated" ? "generated" : "reads-types";
  };
};
