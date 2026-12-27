import { createGlobExpression } from "../glob-expression.ts";
import { TRAILING_SEPARATORS } from "./path-separator.ts";
import type { RepoPath } from "./repo-path-types.ts";

const ROOT_MANIFEST = "package.json";

const LEADING_CURRENT_FOLDER = /^\.\//;

const mapGlobToManifestExpression = (glob: string): RegExp =>
  createGlobExpression(
    `${glob.replace(LEADING_CURRENT_FOLDER, "").replace(TRAILING_SEPARATORS, "")}/${ROOT_MANIFEST}`,
  );

export const mapManifestToWorkspaceMembership = (request: {
  readonly manifest: RepoPath;
  readonly globs: readonly string[];
}): "member" | "outside" => {
  if (request.manifest === ROOT_MANIFEST) return "member";
  const included = request.globs
    .filter((glob) => !glob.startsWith("!"))
    .some((glob) => mapGlobToManifestExpression(glob).test(request.manifest));
  const excluded = request.globs
    .filter((glob) => glob.startsWith("!"))
    .some((glob) => mapGlobToManifestExpression(glob.slice(1)).test(request.manifest));
  return included && !excluded ? "member" : "outside";
};
