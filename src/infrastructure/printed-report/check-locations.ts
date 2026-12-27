import type {
  CheckArguments,
  CheckLocations,
} from "../../application/ports/command/command-arguments.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { CommandLineFailure } from "../../domain/command-line/command-line-failure.ts";
import type { VersionOneLoadFailure } from "../../domain/report/upgrade/version-one-load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { REPORT_OUTPUTS, type ReportOutput } from "../../domain/settings/report-output.ts";
import { createArgumentsInvalid } from "../command-line/arguments/argument-problem.ts";
import { parseCheckArguments } from "../command-line/arguments/command-arguments.ts";
import { mapEntryToInstallRoot } from "../node/modules/install-root.ts";

const SELECTION_FILE_NAME = "disciplines.json";

type CheckLocationsFailure =
  | Extract<VersionOneLoadFailure, { readonly kind: "selection-absent" }>
  | CommandLineFailure;

export const readVersionOneRepoRoot = (request: {
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly repo: string;
}): Result<AbsolutePath, CheckLocationsFailure> => {
  const resolved = request.path.resolve({ path: request.repo });
  if (resolved.outcome === "failed") {
    return createArgumentsInvalid({ problem: { kind: "repo-unresolvable", given: request.repo } });
  }
  const selection = request.path.join({ segments: [resolved.value, SELECTION_FILE_NAME] });
  return request.fileText.exists({ path: selection }) === "absent"
    ? { outcome: "failed", error: { kind: "selection-absent", repo: request.repo } }
    : resolved;
};

export const readCheckLocations = (request: {
  readonly arguments: CheckArguments<ReportOutput>;
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly moduleUrl: string;
}): Result<CheckLocations, CheckLocationsFailure> => {
  const repoRoot = readVersionOneRepoRoot({
    path: request.path,
    fileText: request.fileText,
    repo: request.arguments.repo,
  });
  if (repoRoot.outcome === "failed") {
    return repoRoot;
  }
  const installRoot = mapEntryToInstallRoot({
    path: request.path,
    moduleUrl: request.moduleUrl,
    entry: "command",
  });
  return installRoot.outcome === "failed"
    ? installRoot
    : {
        outcome: "ok",
        value: {
          arguments: request.arguments,
          repoRoot: repoRoot.value,
          installRoot: installRoot.value,
        },
      };
};

export const mapArgumentsToCheckLocations = (request: {
  readonly arguments: readonly string[];
  readonly path: PathPort;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly moduleUrl: string;
}): Result<CheckLocations, CheckLocationsFailure> => {
  const parsed = parseCheckArguments({
    arguments: request.arguments,
    reportOutputs: REPORT_OUTPUTS,
  });
  return parsed.outcome === "failed"
    ? parsed
    : readCheckLocations({ ...request, arguments: parsed.value });
};
