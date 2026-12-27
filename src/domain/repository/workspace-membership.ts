import { createGlobExpression } from "../glob-expression.ts";
import { TRAILING_SEPARATORS } from "./path-separator.ts";
import type { RepoPath } from "./repo-path-types.ts";

const ROOT_MANIFEST = "package.json";

const LEADING_CURRENT_FOLDER = /^\.\//;

const INNERMOST_BRACES = /\{([^{}]*)\}/;

const createBraceExpansions = (glob: string): readonly string[] => {
  const braces = INNERMOST_BRACES.exec(glob);
  if (braces === null) return [glob];
  const [written, choices = ""] = braces;
  return choices
    .split(",")
    .flatMap((choice) =>
      createBraceExpansions(
        `${glob.slice(0, braces.index)}${choice}${glob.slice(braces.index + written.length)}`,
      ),
    );
};

const mapGlobToManifestExpressions = (glob: string): readonly RegExp[] =>
  createBraceExpansions(glob).map((expanded) =>
    createGlobExpression(
      `${expanded.replace(LEADING_CURRENT_FOLDER, "").replace(TRAILING_SEPARATORS, "")}/${ROOT_MANIFEST}`,
    ),
  );

const mapGlobToHolding = (request: {
  readonly glob: string;
  readonly manifest: RepoPath;
}): "held" | "unheld" =>
  mapGlobToManifestExpressions(request.glob).some((expression) => expression.test(request.manifest))
    ? "held"
    : "unheld";

export const mapManifestToWorkspaceMembership = (request: {
  readonly manifest: RepoPath;
  readonly globs: readonly string[];
}): "member" | "outside" => {
  if (request.manifest === ROOT_MANIFEST) return "member";
  const included = request.globs
    .filter((glob) => !glob.startsWith("!"))
    .some((glob) => mapGlobToHolding({ glob, manifest: request.manifest }) === "held");
  const excluded = request.globs
    .filter((glob) => glob.startsWith("!"))
    .some(
      (glob) => mapGlobToHolding({ glob: glob.slice(1), manifest: request.manifest }) === "held",
    );
  return included && !excluded ? "member" : "outside";
};
