import type {
  DirectoryEntry,
  DirectoryFailure,
  DirectoryPort,
} from "../../src/application/ports/file-system/directory-port.ts";
import type {
  DirectoryTreeListFailure,
  DirectoryTreePort,
} from "../../src/application/ports/file-system/directory-tree-port.ts";
import type { PathPort, UnresolvablePath } from "../../src/application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { listChecksProjectionFileNames } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { ARTEFACTS_FOLDER, BUILD_FOLDER } from "../packaging/packing/package-commands.ts";

export type SourceTree = {
  readonly repoRoot: AbsolutePath;
  readonly directory: Pick<DirectoryPort, "list">;
  readonly directoryTree: Pick<DirectoryTreePort, "list">;
  readonly path: Pick<PathPort, "join" | "resolve">;
};

export type SourceFilesFailure =
  | { readonly kind: "root-unlisted"; readonly failure: DirectoryFailure }
  | { readonly kind: "folder-unresolved"; readonly failure: UnresolvablePath }
  | { readonly kind: "folder-unlisted"; readonly failure: DirectoryTreeListFailure };

const SOURCE_FILE = /\.(?:[cm]?[jt]s|tsx)$/;

const UNREAD_PATH = /(?:^|\/)(?:\.[^/]*|node_modules)(?:\/|$)/;

const BUILT_FOLDERS: readonly string[] = [BUILD_FOLDER, ARTEFACTS_FOLDER];

const PROJECTED_FILES: readonly string[] = [
  ...listChecksProjectionFileNames({ kind: "mjs" }),
  ...listChecksProjectionFileNames({ kind: "ts" }),
];

const listFolderFiles = (
  request: SourceTree & { readonly folder: string },
): Result<readonly string[], SourceFilesFailure> => {
  const folder = request.path.resolve({
    path: request.path.join({ segments: [request.repoRoot, request.folder] }),
  });
  if (folder.outcome === "failed") {
    return { outcome: "failed", error: { kind: "folder-unresolved", failure: folder.error } };
  }
  const entries = request.directoryTree.list({ path: folder.value });
  return entries.outcome === "failed"
    ? { outcome: "failed", error: { kind: "folder-unlisted", failure: entries.error } }
    : {
        outcome: "ok",
        value: entries.value.flatMap(({ kind, path }) =>
          kind === "file" ? [`${request.folder}/${path}`] : [],
        ),
      };
};

const listEntryFiles = (
  request: SourceTree & { readonly entry: DirectoryEntry },
): Result<readonly string[], SourceFilesFailure> =>
  request.entry.kind === "file"
    ? { outcome: "ok", value: [request.entry.name] }
    : listFolderFiles({ ...request, folder: request.entry.name });

export const listSourceFiles = (
  request: SourceTree,
): Result<readonly string[], SourceFilesFailure> => {
  const root = request.directory.list({ path: request.repoRoot });
  if (root.outcome === "failed") {
    return { outcome: "failed", error: { kind: "root-unlisted", failure: root.error } };
  }
  const files = gatheredOutcomes({
    outcomes: root.value
      .filter(({ name }) => !UNREAD_PATH.test(name) && !BUILT_FOLDERS.includes(name))
      .map((entry) => listEntryFiles({ ...request, entry })),
  });
  return files.outcome === "failed"
    ? files
    : {
        outcome: "ok",
        value: files.value.filter(
          (file) =>
            SOURCE_FILE.test(file) && !UNREAD_PATH.test(file) && !PROJECTED_FILES.includes(file),
        ),
      };
};
