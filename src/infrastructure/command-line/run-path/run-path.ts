import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { FilePresence } from "../../../domain/repository/file-presence.ts";
import type { Result } from "../../../domain/result.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../domain/settings/upgrade/version-one-file-names.ts";

export type RunPath = "version-1" | "version-2" | "no-settings";

type RunPathRequest = {
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
};

const presenceOf = (request: RunPathRequest & { readonly name: string }): FilePresence =>
  request.fileText.exists({
    path: request.path.join({ segments: [request.repoRoot, request.name] }),
  });

export const runPathOf = (request: RunPathRequest): Result<RunPath, RunLoadFailure> => {
  const versionOne = presenceOf({ ...request, name: VERSION_ONE_SETTINGS_FILE_NAME });
  const versionTwo = presenceOf({ ...request, name: SETTINGS_FILE_NAME });
  if (versionOne === "present" && versionTwo === "present") {
    return {
      outcome: "failed",
      error: {
        context: "settings",
        failure: { kind: "settings-in-both-versions", repo: request.repoRoot },
      },
    };
  }
  if (versionOne === "present") {
    return { outcome: "ok", value: "version-1" };
  }
  return { outcome: "ok", value: versionTwo === "present" ? "version-2" : "no-settings" };
};
