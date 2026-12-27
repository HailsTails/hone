import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type { VersionOneLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../domain/settings/upgrade/version-one-file-names.ts";
import { createArgumentsInvalid } from "../../command-line/arguments/argument-problem.ts";

type VersionOneRepoRootFailure =
  | Extract<VersionOneLoadFailure, { readonly kind: "selection-absent" }>
  | CommandLineFailure;

export const readVersionOneRepoRoot = (request: {
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly repo: string;
}): Result<AbsolutePath, VersionOneRepoRootFailure> => {
  const resolved = request.path.resolve({ path: request.repo });
  if (resolved.outcome === "failed") {
    return createArgumentsInvalid({ problem: { kind: "repo-unresolvable", given: request.repo } });
  }
  const selection = request.path.join({
    segments: [resolved.value, VERSION_ONE_SETTINGS_FILE_NAME],
  });
  return request.fileText.exists({ path: selection }) === "absent"
    ? { outcome: "failed", error: { kind: "selection-absent", repo: request.repo } }
    : resolved;
};
