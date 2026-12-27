import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../../../../node/file-system/file-system-port.ts";
import type { TemporaryDirectoryRefused } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";

const path = createDefaultPathPort({});
const directories = createDefaultDirectoryPort({});
const text = createDefaultFileTextPort({});

export const OXLINT_CONFIGURATION = ".oxlintrc.json";

type WorkspaceFile = { readonly folder: AbsolutePath; readonly file: string };

export const writeWorkspaceFile = (
  request: WorkspaceFile & { readonly contents: string },
): Result<string, RunnerFailure> => {
  const file = path.join({ segments: [request.folder, request.file] });
  const written = text.write({ path: file, text: request.contents });
  return written.outcome === "failed"
    ? createToolFailure({
        fault: {
          kind: "oxlint-workspace-file-unwritten",
          path: written.error.path,
          detail: written.error.detail,
        },
      })
    : { outcome: "ok", value: file };
};

export const writeWorkspaceFolder = (request: WorkspaceFile): Result<string, RunnerFailure> => {
  const folder = path.resolve({
    path: path.directoryOf({ path: path.join({ segments: [request.folder, request.file] }) }),
  });
  if (folder.outcome === "failed") return createToolFailure({ fault: folder.error });
  const created = directories.create({ path: folder.value });
  return created.outcome === "failed"
    ? createToolFailure({
        fault: {
          kind: "oxlint-workspace-folder-uncreated",
          path: created.error.path,
          detail: created.error.detail,
        },
      })
    : folder;
};

export const mapWorkspaceFailureToRunnerFailure = (request: {
  readonly failure: RunnerFailure | TemporaryDirectoryRefused;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } =>
  request.failure.kind === "temporary-directory-failed"
    ? createToolFailure({ fault: request.failure })
    : { outcome: "failed", error: request.failure };
