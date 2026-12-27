import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createDefaultJsoncTreePort, type JsoncTree } from "../../../kernel/jsonc-parse.ts";
import { readPnpmWorkspacePackages } from "./pieces/dependency-files.ts";
import type { WalkerDisk, WalkerFile } from "./pieces/walker-piece.ts";

const jsoncTree = createDefaultJsoncTreePort({ trailingCommas: "refused" });

const mapTreeToStrings = (tree: JsoncTree | undefined): readonly string[] =>
  tree?.kind === "array"
    ? tree.elements.flatMap((element) => (element.kind === "string" ? [element.value] : []))
    : [];

const mapTreeToProperty = (request: {
  readonly tree: JsoncTree | undefined;
  readonly key: string;
}): JsoncTree | undefined =>
  request.tree?.kind === "object"
    ? request.tree.properties.find(({ key }) => key === request.key)?.value
    : undefined;

const mapManifestToWorkspaceGlobs = (source: string): readonly string[] => {
  const parsed = jsoncTree.parse({ source });
  if (parsed.outcome === "failed") return [];
  const workspaces = mapTreeToProperty({ tree: parsed.value, key: "workspaces" });
  return workspaces?.kind === "object"
    ? mapTreeToStrings(mapTreeToProperty({ tree: workspaces, key: "packages" }))
    : mapTreeToStrings(workspaces);
};

const mapPnpmWorkspaceToGlobs = (file: WalkerFile): readonly string[] => {
  const packages = readPnpmWorkspacePackages(file);
  return packages.outcome === "ok" ? (packages.value ?? []) : [];
};

const mapManifestFileToGlobs = (file: WalkerFile): readonly string[] => {
  const text = file.readText();
  return text.outcome === "ok" ? mapManifestToWorkspaceGlobs(text.value) : [];
};

const WORKSPACE_DECLARATIONS = [
  { file: "package.json", readGlobs: mapManifestFileToGlobs },
  { file: "pnpm-workspace.yaml", readGlobs: mapPnpmWorkspaceToGlobs },
] as const;

export const readWorkspaceGlobs = (request: {
  readonly disk: WalkerDisk;
  readonly files: readonly RepoPath[];
}): readonly string[] =>
  WORKSPACE_DECLARATIONS.flatMap(({ file, readGlobs }) => {
    const declaration = request.files.find((path) => path === file);
    if (declaration === undefined) return [];
    return readGlobs({
      file: declaration,
      readText: () => {
        const text = request.disk.readText({ path: `${request.disk.root}/${declaration}` });
        return text.outcome === "ok"
          ? text
          : {
              outcome: "failed",
              error: { kind: "file-unreadable", file: declaration, detail: text.error.detail },
            };
      },
    });
  });
