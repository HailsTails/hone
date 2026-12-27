import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../domain/settings/upgrade/version-one-file-names.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";

export const VERSION_ONE_UPGRADE_NEEDED: RunLoadFailure = {
  context: "settings",
  failure: {
    kind: "upgrade-needed",
    path: VERSION_ONE_SETTINGS_FILE_NAME,
    outdated: "version-one-file",
  },
};

export const readSettingsAbsentFailure = (request: {
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
}): RunLoadFailure =>
  request.fileText.exists({
    path: request.path.join({ segments: [request.repoRoot, VERSION_ONE_SETTINGS_FILE_NAME] }),
  }) === "present"
    ? VERSION_ONE_UPGRADE_NEEDED
    : { context: "settings", failure: { kind: "config-absent", repo: request.repoRoot } };
