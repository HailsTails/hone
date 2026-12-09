import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { PROJECTION_FILE_NAME } from "../../../../../domain/settings/settings-file.ts";

export type ChecksProjectionOutputs =
  | {
      readonly kind: "mjs";
      readonly configuration: RepoPath;
      readonly declaration: RepoPath;
      readonly checks: RepoPath;
      readonly checksDeclaration: RepoPath;
      readonly checksImport: string;
    }
  | {
      readonly kind: "ts";
      readonly configuration: RepoPath;
      readonly checks: RepoPath;
      readonly checksImport: string;
    };

export const createChecksProjectionOutputs = (request: {
  readonly kind: ProjectionKind;
}): ChecksProjectionOutputs => {
  switch (request.kind) {
    case "mjs":
      return {
        kind: "mjs",
        configuration: repoPathOf(PROJECTION_FILE_NAME),
        declaration: repoPathOf("hone.eslint.d.mts"),
        checks: repoPathOf("hone.eslint.checks.mjs"),
        checksDeclaration: repoPathOf("hone.eslint.checks.d.mts"),
        checksImport: "hone.eslint.checks.mjs",
      };
    case "ts":
      return {
        kind: "ts",
        configuration: repoPathOf("hone.eslint.ts"),
        checks: repoPathOf("hone.eslint.checks.ts"),
        checksImport: "hone.eslint.checks.js",
      };
  }
};

export const listChecksProjectionOutputs = (kind: ProjectionKind): readonly RepoPath[] => {
  const outputs = createChecksProjectionOutputs({ kind });
  return outputs.kind === "mjs"
    ? [outputs.configuration, outputs.declaration, outputs.checks, outputs.checksDeclaration]
    : [outputs.configuration, outputs.checks];
};
