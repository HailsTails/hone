import { mapSpecifierToPackageListing } from "../runner/package-listing.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type OwnPackage = { readonly name: string; readonly manifest: RepoPath };

export type ImportReach =
  | { readonly reach: "relative" }
  | {
      readonly reach: "declared";
      readonly ownPackages: readonly OwnPackage[];
      readonly readResolvedFile: () => RepoPath | undefined;
    };

const INSTALLED_PACKAGES_FOLDER = "node_modules";

const RELATIVE_SPECIFIER = /^\.\.?(\/|$)/;

const SCRIPT_EXTENSION = /\.[cm]?jsx?$/;

const TYPESCRIPT_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

const mapSegmentsToPath = (segments: readonly string[]): readonly string[] | undefined =>
  segments.reduce<readonly string[] | undefined>((walked, segment) => {
    if (walked === undefined) return undefined;
    if (segment === "" || segment === ".") return walked;
    if (segment === "..") return walked.length === 0 ? undefined : walked.slice(0, -1);
    return [...walked, segment];
  }, []);

const mapJoinedToCandidates = (joined: string): readonly string[] => {
  const extension = SCRIPT_EXTENSION.exec(joined)?.[0];
  const written = extension === undefined ? [] : (TYPESCRIPT_EXTENSIONS[extension] ?? []);
  const stem = extension === undefined ? joined : joined.slice(0, -extension.length);
  return [
    joined,
    ...written.map((replacement) => `${stem}${replacement}`),
    `${joined}.ts`,
    `${joined}.tsx`,
    `${joined}.d.ts`,
    `${joined}/index.ts`,
    `${joined}/index.tsx`,
  ];
};

const mapRelativeImportToRepoPath = (request: {
  readonly importer: RepoPath;
  readonly specifier: string;
  readonly files: ReadonlySet<string>;
}): RepoPath | undefined => {
  const walked = mapSegmentsToPath([
    ...request.importer.split("/").slice(0, -1),
    ...request.specifier.split("/"),
  ]);
  if (walked === undefined || walked.length === 0) return undefined;
  const joined = walked.join("/");
  const present = mapJoinedToCandidates(joined).find((candidate) => request.files.has(candidate));
  const target = present ?? joined;
  return isRepoPath(target) ? target : undefined;
};

const mapDeclaredImportToRepoPath = (request: {
  readonly specifier: string;
  readonly files: ReadonlySet<string>;
  readonly ownPackages: readonly OwnPackage[];
  readonly readResolvedFile: () => RepoPath | undefined;
}): RepoPath | undefined => {
  const resolved = request.readResolvedFile();
  if (
    resolved !== undefined &&
    request.files.has(resolved) &&
    !resolved.split("/").includes(INSTALLED_PACKAGES_FOLDER)
  ) {
    return resolved;
  }
  return request.ownPackages.find(
    ({ name }) =>
      mapSpecifierToPackageListing({ specifier: request.specifier, packageNames: [name] }) ===
      "listed",
  )?.manifest;
};

export const mapImportToRepoPath = (request: {
  readonly importer: RepoPath;
  readonly specifier: string;
  readonly files: ReadonlySet<string>;
  readonly reach: ImportReach;
}): RepoPath | undefined => {
  if (RELATIVE_SPECIFIER.test(request.specifier)) return mapRelativeImportToRepoPath(request);
  return request.reach.reach === "relative"
    ? undefined
    : mapDeclaredImportToRepoPath({ ...request, ...request.reach });
};
