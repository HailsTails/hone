import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { ParserText } from "../../../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { isRepoPath } from "../../../../../domain/repository/repo-path.ts";
import {
  type AnsweredByPlace,
  mapAnsweredByPlaceToHolding,
} from "../../../../../domain/runner/answered-by-place.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type { NotIncludedCause } from "../../../../../domain/runner/projection-cause.ts";
import type { RunnerOutcome } from "../../../../../domain/runner/runner-failure.ts";
import type { TeamConfigFault } from "../../../../../domain/runner/team-config-fault.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { mappedOutcome } from "../checks-outcomes.ts";
import type { SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import { mapFileToReachedChecks } from "../checks-runner/checks-selection.ts";
import {
  type GoverningIgnores,
  readBrokenConfigVerdict,
  readConfigFilesAbove,
} from "../config-roots/governing-config.ts";
import type {
  ConfigFileSearch,
  FileReading,
  FolderConfigFiles,
  QueryInstance,
} from "../eslint-port/config-reading.ts";
import {
  type CheckedFile,
  enabledEverywhere,
  enforcedIn,
  type Holding,
  mapCheckedFileToSetting,
  type ProjectionEffect,
} from "./checks-rule-effects.ts";

export type QueriedFiles = {
  readonly ignored: readonly RepoPath[];
  readonly checked: readonly CheckedFile[];
};

export type ConfiguredFile = CheckedFile & { readonly configFile: ConfigFileSearch };

export type ConfiguredFiles = {
  readonly ignored: readonly RepoPath[];
  readonly checked: readonly ConfiguredFile[];
};

export type ConfigLocation = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly governingIgnoreOf: GoverningIgnores;
  readonly names: { readonly settingsFile: string; readonly projectionFile: string };
};

type UnloadableConfig = {
  readonly file: RepoPath;
  readonly thrown: ParserText<"eslint">;
  readonly configFile: string;
  readonly location: ConfigLocation;
};

const createFoundConfigFault = (request: UnloadableConfig): TeamConfigFault => {
  const { configFile, file, location, thrown } = request;
  const placed = location.path.relative({ from: location.repoRoot, to: configFile });
  if (placed.relation === "different-root" || !isRepoPath(placed.path)) {
    return { kind: "file-config-unloadable", file, configFile, thrown };
  }
  const folder = location.path.repositoryDirectoryOf({ path: placed.path });
  return folder === "." || folder === ""
    ? { kind: "file-config-unloadable", file, configFile: placed.path, thrown }
    : {
        kind: "folder-config-unloadable",
        file,
        configFile: placed.path,
        thrown,
        folder,
        settingsFile: location.names.settingsFile,
      };
};

const mapSearchToConfigFault = (
  request: Omit<UnloadableConfig, "configFile"> & { readonly search: ConfigFileSearch },
): TeamConfigFault => {
  const { file, search, thrown } = request;
  switch (search.kind) {
    case "found":
      return createFoundConfigFault({ ...request, configFile: search.path });
    case "none":
      return {
        kind: "file-config-missing",
        file,
        projectionFile: request.location.names.projectionFile,
      };
    case "unknown":
      return { kind: "file-config-unlocated", file, thrown };
  }
};

const createIgnoredFile = (request: {
  readonly file: RepoPath;
}): RunnerOutcome<ConfiguredFiles> => ({
  outcome: "ok",
  value: { ignored: [request.file], checked: [] },
});

const createUnloadableConfigFailure = (
  request: Omit<UnloadableConfig, "configFile"> & { readonly search: ConfigFileSearch },
): RunnerOutcome<ConfiguredFiles> => ({
  outcome: "failed",
  error: { kind: "team-config-unloadable", detail: mapSearchToConfigFault(request) },
});

type UnloadedFile = Omit<UnloadableConfig, "configFile" | "location"> & {
  readonly search: ConfigFileSearch;
};

type ReadFile =
  | { readonly kind: "settled"; readonly outcome: RunnerOutcome<ConfiguredFiles> }
  | ({ readonly kind: "unloaded" } & UnloadedFile);

const mapReadingToReadFile = (request: {
  readonly file: RepoPath;
  readonly reading: FileReading;
}): ReadFile => {
  const { file } = request;
  const { configFile, setting } = request.reading;
  if (setting.outcome === "failed") {
    return setting.error.kind === "team-config-unloadable" &&
      setting.error.detail.kind === "parser-text"
      ? { kind: "unloaded", file, thrown: setting.error.detail, search: configFile }
      : { kind: "settled", outcome: setting };
  }
  switch (setting.value.ignored) {
    case "ignored":
      return { kind: "settled", outcome: createIgnoredFile({ file }) };
    case "checked":
      return {
        kind: "settled",
        outcome: {
          outcome: "ok",
          value: { ignored: [], checked: [{ file, states: setting.value.states, configFile }] },
        },
      };
  }
};

const readUnloadedFile = async (
  request: UnloadedFile & {
    readonly location: ConfigLocation;
    readonly folderConfigFiles: FolderConfigFiles;
  },
): Promise<RunnerOutcome<ConfiguredFiles>> => {
  if (request.search.kind !== "found") return createUnloadableConfigFailure(request);
  const verdict = await readBrokenConfigVerdict({
    lookup: { ...request.location, folderConfigFiles: request.folderConfigFiles },
    brokenConfig: request.search.path,
    file: request.file,
  });
  switch (verdict) {
    case "ignored-by-governing-config":
      return createIgnoredFile({ file: request.file });
    case "not-ignored":
      return createUnloadableConfigFailure(request);
  }
};

const listBrokenConfigs = (request: { readonly files: readonly ReadFile[] }): readonly string[] =>
  request.files.flatMap((entry) =>
    entry.kind === "unloaded" && entry.search.kind === "found" ? [entry.search.path] : [],
  );

export const readConfiguredFiles = async (request: {
  readonly query: QueryInstance;
  readonly files: readonly RepoPath[];
  readonly ruleIds: readonly string[];
  readonly location: ConfigLocation;
}): Promise<RunnerOutcome<ConfiguredFiles>> => {
  const { query, location } = request;
  const readings = await query.read({ files: request.files, ruleIds: request.ruleIds });
  const files = [...readings].map(([file, reading]) => mapReadingToReadFile({ file, reading }));
  const folderConfigFiles = await readConfigFilesAbove({
    ...location,
    query,
    brokenConfigs: listBrokenConfigs({ files }),
  });
  const outcomes = await Promise.all(
    files.map((entry) =>
      entry.kind === "settled"
        ? Promise.resolve(entry.outcome)
        : readUnloadedFile({ ...entry, location, folderConfigFiles }),
    ),
  );
  return mappedOutcome({
    outcome: gatheredOutcomes({
      outcomes: outcomes.map((outcome) => listedOutcome({ outcome })),
    }),
    map: (configured) => ({
      ignored: configured.flatMap(({ ignored }) => ignored),
      checked: configured.flatMap(({ checked }) => checked),
    }),
  });
};

const answeredHolds = (request: {
  readonly answeredByPlace: AnsweredByPlace;
  readonly entry: Pick<SelectedNamedCheck, "ruleSet" | "address" | "symptom">;
  readonly file: RepoPath;
}): Holding =>
  mapAnsweredByPlaceToHolding({
    byPlace: request.answeredByPlace,
    ...request.entry,
    file: request.file,
  });

type ProjectedRule = Pick<
  SelectedNamedCheck,
  "ruleSet" | "address" | "symptom" | "ruleId" | "scope"
>;

export type ProjectionRequest = {
  readonly selected: readonly ProjectedRule[];
  readonly answeredByPlace: AnsweredByPlace;
  readonly queried: QueriedFiles;
  readonly testFiles: TestFiles;
};

const listUnconfiguredRules = (request: ProjectionRequest): readonly NotIncludedCause[] =>
  request.selected
    .filter(
      (entry) =>
        enabledEverywhere({
          ruleIds: [entry.ruleId],
          checked: request.queried.checked.filter(
            ({ file }) =>
              mapFileToCheckReach({ file, testFiles: request.testFiles, scope: entry.scope }) ===
              "reached",
          ),
        }) === "not-in-effect",
    )
    .map(({ ruleId }): NotIncludedCause => ({ kind: "eslint-rule-unconfigured", ruleId }));

const listUnappliedRecord = (request: {
  readonly checked: CheckedFile;
  readonly ruleId: string;
}): readonly NotIncludedCause[] => {
  const recorded = { recordedFile: request.checked.file, ruleId: request.ruleId };
  switch (mapCheckedFileToSetting(request)) {
    case "off":
      return [];
    case "on":
      return [{ kind: "eslint-recorded-rule-on", ...recorded }];
    case "unconfigured":
      return [{ kind: "eslint-recorded-rule-unconfigured", ...recorded }];
  }
};

const listUnappliedRecords = (request: ProjectionRequest): readonly NotIncludedCause[] =>
  request.queried.checked.flatMap((checked) =>
    mapFileToReachedChecks({
      selected: request.selected,
      file: checked.file,
      testFiles: request.testFiles,
    })
      .filter(
        (entry) =>
          answeredHolds({ answeredByPlace: request.answeredByPlace, entry, file: checked.file }) ===
          "holds",
      )
      .flatMap(({ ruleId }) => listUnappliedRecord({ checked, ruleId })),
  );

export const listProjectionMisses = (request: ProjectionRequest): readonly NotIncludedCause[] => [
  ...listUnconfiguredRules(request),
  ...listUnappliedRecords(request),
];

export const mapProjectionToJudgedMiss = (
  request: ProjectionRequest,
): NotIncludedCause | undefined => {
  const [judged] = listProjectionMisses(request);
  return judged;
};

export const createProjectionEffect = (request: ProjectionRequest): ProjectionEffect =>
  listProjectionMisses(request).length === 0 ? "in-effect" : "not-in-effect";

export const createNamedQueryExceptions = (request: {
  readonly selected: readonly SelectedNamedCheck[];
  readonly answeredByPlace: AnsweredByPlace;
  readonly queried: QueriedFiles;
  readonly testFiles: TestFiles;
}): readonly CheckNativeException[] => {
  return [
    ...request.queried.ignored.flatMap((file) =>
      mapFileToReachedChecks({
        selected: request.selected,
        file,
        testFiles: request.testFiles,
      }).map(({ address }): CheckNativeException => ({
        kind: "ignore",
        check: address,
        file,
      })),
    ),
    ...request.queried.checked.flatMap((checked) =>
      mapFileToReachedChecks({
        selected: request.selected,
        file: checked.file,
        testFiles: request.testFiles,
      })
        .filter((entry) => enforcedIn({ checked, ruleId: entry.ruleId }) === "does-not-hold")
        .filter(
          (entry) =>
            answeredHolds({
              answeredByPlace: request.answeredByPlace,
              entry,
              file: checked.file,
            }) === "does-not-hold",
        )
        .map(({ address }): CheckNativeException => ({
          kind: "config-override",
          check: address,
          file: checked.file,
        })),
    ),
  ];
};
