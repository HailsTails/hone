import type { DirectoryEntry } from "../../src/application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";

export const OXLINT_LAUNCHES_VARIABLE = "HONE_SPEED_BASELINE_OXLINT_LAUNCHES";

export const NODE_OPTIONS_VARIABLE = "NODE_OPTIONS";

export const OXLINT_LAUNCHES_FOLDER = "oxlint-launches";

const OXLINT_SCRIPT = /[\\/]oxlint[\\/]bin[\\/]oxlint$/u;

export const writeOxlintLaunch = (request: {
  readonly script: string | undefined;
  readonly processId: number;
  readonly launchesFolder: string | undefined;
  readonly fileText: Pick<FileTextPort, "write">;
  readonly path: Pick<PathPort, "join">;
  readonly process: Pick<ProcessPort, "writeError">;
}): void => {
  if (request.launchesFolder === undefined || request.script === undefined) return;
  if (!OXLINT_SCRIPT.test(request.script)) return;
  const written = request.fileText.write({
    path: request.path.join({ segments: [request.launchesFolder, `${request.processId}`] }),
    text: "",
  });
  if (written.outcome === "failed") {
    request.process.writeError({
      text: `speed-baseline: Oxlint launch unrecorded at ${written.error.path}: ${written.error.detail.text}\n`,
    });
  }
};

export const mapLaunchEntriesToCount = (request: {
  readonly entries: readonly DirectoryEntry[];
}): number => request.entries.filter((entry) => entry.kind === "file").length;
