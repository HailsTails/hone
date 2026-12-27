import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import {
  answeredAt,
  type AnsweredByPlace,
} from "../../../../../domain/records/answering/records-by-place.ts";
import type { ParserText } from "../../../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { isRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type { NotIncludedCause } from "../../../../../domain/runner/projection-cause.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { TeamConfigFault } from "../../../../../domain/runner/team-config-fault.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { mappedOutcome } from "../checks-outcomes.ts";
import type { SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import { mapFileToReachedChecks } from "../checks-runner/checks-selection.ts";
import { brokenConfigVerdict, type GoverningIgnores } from "../config-roots/governing-config.ts";
import type {
  ConfigFileSearch,
  IgnoredState,
  QueryInstance,
} from "../toolchain/eslint-instance.ts";
import {
  type CheckedFile,
  enabledEverywhere,
  enforcedIn,
  type Holding,
  mapCheckedFileToSetting,
  type ProjectionEffect,
} from "./checks-rule-effects.ts";

type Outcome<Value> = Result<Value, RunnerFailure>;

export type QueriedFiles = {
  readonly ignored: readonly RepoPath[];
  readonly checked: readonly CheckedFile[];
};

type QueriedFile =
  | { readonly file: RepoPath; readonly ignored: "ignored" }
  | {
      readonly file: RepoPath;
      readonly ignored: "checked";
      readonly states: CheckedFile["states"];
    };

export type ConfigLocation = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly governingIgnoreOf: GoverningIgnores;
  readonly names: { readonly settingsFile: string; readonly projectionFile: string };
};

const fileRuleStates = (request: {
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly ruleId: string;
}): Promise<Outcome<CheckedFile["states"]>> =>
  request.query.ruleState({ file: request.file, ruleId: request.ruleId }).then((state) =>
    mappedOutcome({
      outcome: state,
      map: (ruleState) => [{ ruleId: request.ruleId, state: ruleState }],
    }),
  );

const checkedQueriedFile = (request: {
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly ruleIds: readonly string[];
}): Promise<Outcome<readonly QueriedFile[]>> =>
  Promise.all(
    request.ruleIds.map((ruleId) =>
      fileRuleStates({ query: request.query, file: request.file, ruleId }),
    ),
  ).then((outcomes) =>
    mappedOutcome({
      outcome: gatheredOutcomes({ outcomes }),
      map: (states): readonly QueriedFile[] => [{ file: request.file, ignored: "checked", states }],
    }),
  );

const queriedFileOf = (request: {
  readonly ignoredState: Outcome<IgnoredState>;
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly ruleIds: readonly string[];
}): Promise<Outcome<readonly QueriedFile[]>> => {
  if (request.ignoredState.outcome === "failed") {
    return Promise.resolve(request.ignoredState);
  }
  if (request.ignoredState.value === "ignored") {
    return Promise.resolve({ outcome: "ok", value: [{ file: request.file, ignored: "ignored" }] });
  }
  return checkedQueriedFile({ query: request.query, file: request.file, ruleIds: request.ruleIds });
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

const createUnloadableConfigFailure = (
  request: Omit<UnloadableConfig, "configFile"> & { readonly search: ConfigFileSearch },
): Outcome<readonly QueriedFile[]> => ({
  outcome: "failed",
  error: { kind: "team-config-unloadable", detail: mapSearchToConfigFault(request) },
});

const IGNORED_BY_GOVERNING_CONFIG = "ignored-by-governing-config";

const mapSearchToQueriedFiles = (request: {
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly location: ConfigLocation;
  readonly thrown: ParserText<"eslint">;
  readonly search: ConfigFileSearch;
}): Promise<Outcome<readonly QueriedFile[]>> => {
  if (request.search.kind !== "found") {
    return Promise.resolve(createUnloadableConfigFailure(request));
  }
  return brokenConfigVerdict({
    lookup: {
      query: request.query,
      governingIgnoreOf: request.location.governingIgnoreOf,
      path: request.location.path,
      repoRoot: request.location.repoRoot,
    },
    brokenConfig: request.search.path,
    file: request.file,
  }).then((verdict): Outcome<readonly QueriedFile[]> =>
    verdict === IGNORED_BY_GOVERNING_CONFIG
      ? { outcome: "ok", value: [{ file: request.file, ignored: "ignored" }] }
      : createUnloadableConfigFailure(request),
  );
};

const mapFailureToQueriedFiles = (request: {
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly location: ConfigLocation;
  readonly queried: Outcome<readonly QueriedFile[]>;
}): Promise<Outcome<readonly QueriedFile[]>> => {
  const queried = request.queried;
  if (
    queried.outcome === "ok" ||
    queried.error.kind !== "team-config-unloadable" ||
    queried.error.detail.kind !== "parser-text"
  ) {
    return Promise.resolve(queried);
  }
  const thrown = queried.error.detail;
  return request.query.configFileOf({ file: request.file }).then((search) =>
    mapSearchToQueriedFiles({
      query: request.query,
      file: request.file,
      location: request.location,
      thrown,
      search,
    }),
  );
};

const readQueriedFiles = (request: {
  readonly query: QueryInstance;
  readonly file: RepoPath;
  readonly ruleIds: readonly string[];
  readonly location: ConfigLocation;
}): Promise<Outcome<readonly QueriedFile[]>> =>
  request.query
    .ignoredState({ file: request.file })
    .then((ignoredState) => queriedFileOf({ ...request, ignoredState }))
    .then((queried) =>
      mapFailureToQueriedFiles({
        query: request.query,
        file: request.file,
        location: request.location,
        queried,
      }),
    );

const checkedFileOf = (request: { readonly entry: QueriedFile }): readonly CheckedFile[] =>
  request.entry.ignored === "checked"
    ? [{ file: request.entry.file, states: request.entry.states }]
    : [];

const partitionedFiles = (request: { readonly queried: readonly QueriedFile[] }): QueriedFiles => ({
  ignored: request.queried
    .filter((entry) => entry.ignored === "ignored")
    .map((entry) => entry.file),
  checked: request.queried.flatMap((entry) => checkedFileOf({ entry })),
});

export const queriedFiles = (request: {
  readonly query: QueryInstance;
  readonly files: readonly RepoPath[];
  readonly ruleIds: readonly string[];
  readonly location: ConfigLocation;
}): Promise<Outcome<QueriedFiles>> =>
  Promise.all(
    request.files.map((file) =>
      readQueriedFiles({
        query: request.query,
        file,
        ruleIds: request.ruleIds,
        location: request.location,
      }),
    ),
  ).then((outcomes) =>
    mappedOutcome({
      outcome: gatheredOutcomes({ outcomes }),
      map: (queried) => partitionedFiles({ queried }),
    }),
  );

const answeredHolds = (request: {
  readonly answeredByPlace: AnsweredByPlace;
  readonly entry: Pick<SelectedNamedCheck, "ruleSet" | "address" | "symptom">;
  readonly file: RepoPath;
}): Holding =>
  answeredAt({ byPlace: request.answeredByPlace, ...request.entry, file: request.file });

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
