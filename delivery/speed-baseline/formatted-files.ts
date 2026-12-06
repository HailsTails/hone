import type { ProjectionKind } from "../../src/application/ports/settings/settings-file-format.ts";
import { RECORDS_FOLDER } from "../../src/domain/records/hone-records/records-layout.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { SETTINGS_FILE_NAME } from "../../src/domain/settings/settings-file.ts";
import { listChecksProjectionOutputs } from "../../src/infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import { OXLINT_PROJECTION } from "../../src/infrastructure/engines/oxlint/runner/projection/scopes.ts";

const ESLINT_PROJECTIONS: Readonly<Record<ProjectionKind, readonly RepoPath[]>> = {
  mjs: listChecksProjectionOutputs("mjs"),
  ts: listChecksProjectionOutputs("ts"),
};

const mapFileNameToAnyFolderPathspec = (name: string): string => `:(glob)**/${name}`;

export const FORMATTED_FILE_PATHSPECS: readonly string[] = [
  RECORDS_FOLDER,
  ...[SETTINGS_FILE_NAME, OXLINT_PROJECTION, ...Object.values(ESLINT_PROJECTIONS).flat()].map(
    mapFileNameToAnyFolderPathspec,
  ),
];
