import { mapSpecifierToPackageListing } from "../runner/package-listing.ts";
import { mapRepoPathToPlace } from "./installed-place.ts";
import { RELATIVE_SPECIFIER } from "./relative-specifier.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type OwnPackage = { readonly name: string; readonly manifest: RepoPath };

export type ResolvedModule =
  | { readonly resolved: "file"; readonly file: RepoPath }
  | { readonly resolved: "outside" }
  | { readonly resolved: "none" };

export type ImportReach =
  | { readonly reach: "relative" }
  | {
      readonly reach: "declared";
      readonly readOwnPackages: () => readonly OwnPackage[];
      readonly readResolvedModule: () => ResolvedModule;
      readonly mapFileToHolding: (request: { readonly file: RepoPath }) => "held" | "unheld";
    };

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

const mapFileToManifestFolder = (manifest: RepoPath): string =>
  manifest.slice(0, manifest.lastIndexOf("/") + 1);

const mapResolvedFileToRepoPath = (request: {
  readonly file: RepoPath;
  readonly files: ReadonlySet<string>;
  readonly readOwnPackages: () => readonly OwnPackage[];
  readonly mapFileToHolding: (request: { readonly file: RepoPath }) => "held" | "unheld";
}): RepoPath | undefined => {
  if (mapRepoPathToPlace(request.file) === "installed") return undefined;
  if (request.files.has(request.file)) return request.file;
  if (request.mapFileToHolding({ file: request.file }) === "held") return request.file;
  const [nearest] = request
    .readOwnPackages()
    .filter(({ manifest }) => request.file.startsWith(mapFileToManifestFolder(manifest)))
    .toSorted((left, right) => right.manifest.length - left.manifest.length);
  return nearest?.manifest ?? request.file;
};

const mapUnresolvedImportToRepoPath = (request: {
  readonly specifier: string;
  readonly readOwnPackages: () => readonly OwnPackage[];
}): RepoPath | undefined => {
  const named = request
    .readOwnPackages()
    .filter(
      ({ name }) =>
        mapSpecifierToPackageListing({ specifier: request.specifier, packageNames: [name] }) ===
        "listed",
    );
  const [only, ...others] = named;
  return others.length === 0 ? only?.manifest : undefined;
};

const mapDeclaredImportToRepoPath = (request: {
  readonly specifier: string;
  readonly files: ReadonlySet<string>;
  readonly readOwnPackages: () => readonly OwnPackage[];
  readonly readResolvedModule: () => ResolvedModule;
  readonly mapFileToHolding: (request: { readonly file: RepoPath }) => "held" | "unheld";
}): RepoPath | undefined => {
  const resolved = request.readResolvedModule();
  if (resolved.resolved === "outside") return undefined;
  return resolved.resolved === "file"
    ? mapResolvedFileToRepoPath({ ...request, file: resolved.file })
    : mapUnresolvedImportToRepoPath(request);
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
