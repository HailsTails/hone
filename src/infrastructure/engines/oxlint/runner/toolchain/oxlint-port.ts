import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { TypeNeed } from "../../../../../domain/runner/type-need.ts";
import { runInFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { mapRulesToTypeNeed, type SelectedOxlintRule } from "../selected-rule.ts";
import { createMeasurementConfiguration } from "./measurement-configuration.ts";
import { runOxlintProcess, mapDiagnosticsToSites, type OxlintSite } from "./oxlint-diagnostics.ts";
import { disableInspection } from "./oxlint-directives.ts";
import {
  mapWorkspaceFailureToRunnerFailure,
  OXLINT_CONFIGURATION,
  writeWorkspaceFile,
  writeWorkspaceFolder,
} from "./oxlint-workspace.ts";

const EXAMPLE_TSCONFIG = {
  compilerOptions: {
    strict: true,
    noUncheckedIndexedAccess: true,
    module: "preserve",
    moduleDetection: "force",
    types: [],
  },
  include: ["sources"],
};
const CATEGORIES = { correctness: "off" };
const PREPARED: Result<null, RunnerFailure> = { outcome: "ok", value: null };

export type RunOxlint = (request: {
  readonly cli: string;
  readonly resolveFrom: AbsolutePath;
  readonly rules: readonly SelectedOxlintRule[];
  readonly sources: readonly { readonly fileName: string; readonly source: string }[];
}) => Promise<Result<readonly OxlintSite[], RunnerFailure>>;

const runSteps = (request: {
  readonly steps: readonly (() => Result<string, RunnerFailure>)[];
}): Result<null, RunnerFailure> =>
  request.steps.reduce<Result<null, RunnerFailure>>((previous, step) => {
    if (previous.outcome === "failed") return previous;
    const stepped = step();
    return stepped.outcome === "failed" ? stepped : previous;
  }, PREPARED);

const mapSourcesToWrites = (request: {
  readonly folder: AbsolutePath;
  readonly sources: ReadonlyMap<string, Buffer>;
}): readonly (() => Result<string, RunnerFailure>)[] =>
  [...request.sources].map(
    ([file, source]) =>
      () =>
        writeWorkspaceFile({ folder: request.folder, file, contents: source.toString() }),
  );

const mapTypeNeedToWrites = (request: {
  readonly folder: AbsolutePath;
  readonly typeNeed: TypeNeed;
}): readonly (() => Result<string, RunnerFailure>)[] =>
  request.typeNeed === "needs-types"
    ? [
        () =>
          writeWorkspaceFile({
            folder: request.folder,
            file: "tsconfig.json",
            contents: JSON.stringify(EXAMPLE_TSCONFIG),
          }),
      ]
    : [];

type OxlintRequest = Parameters<RunOxlint>[0];

const createWorkspaceSources = (sources: OxlintRequest["sources"]): ReadonlyMap<string, Buffer> =>
  new Map(
    sources.map(({ fileName, source }, index) => [
      `sources/${index}/${fileName.slice(fileName.lastIndexOf("/") + 1)}`,
      Buffer.from(source),
    ]),
  );

const runInWorkspace = (
  request: OxlintRequest & { readonly folder: AbsolutePath },
): Result<readonly OxlintSite[], RunnerFailure> => {
  const sources = createWorkspaceSources(request.sources);
  const files = [...sources.keys()];
  const invocation = {
    cli: request.cli,
    folder: request.folder,
    files,
    config: OXLINT_CONFIGURATION,
    targets: ["sources"],
  };
  const { folder } = request;
  const prepared = runSteps({
    steps: [
      () =>
        writeWorkspaceFile({
          folder,
          file: OXLINT_CONFIGURATION,
          contents: JSON.stringify({ categories: CATEGORIES }),
        }),
      ...files.map((file) => () => writeWorkspaceFolder({ folder, file })),
      ...mapSourcesToWrites({ folder, sources }),
    ],
  });
  if (prepared.outcome === "failed") return prepared;
  const withDisablesRemoved = disableInspection.createSourcesWithoutDisables({
    ...invocation,
    sources,
  });
  if (withDisablesRemoved.outcome === "failed") return withDisablesRemoved;
  const measurement = createMeasurementConfiguration(request.rules);
  const typeNeed = mapRulesToTypeNeed(request.rules);
  const measurementPrepared = runSteps({
    steps: [
      ...mapSourcesToWrites({ folder, sources: withDisablesRemoved.value }),
      () =>
        writeWorkspaceFile({
          folder,
          file: OXLINT_CONFIGURATION,
          contents: JSON.stringify(measurement),
        }),
      ...mapTypeNeedToWrites({ folder, typeNeed }),
    ],
  });
  if (measurementPrepared.outcome === "failed") return measurementPrepared;
  const selected = Object.keys(measurement.rules);
  const diagnostics = runOxlintProcess({
    ...invocation,
    purpose: "lint",
    options: typeNeed === "needs-types" ? ["--type-aware"] : [],
    rules: selected.length,
  });
  return diagnostics.outcome === "failed"
    ? diagnostics
    : mapDiagnosticsToSites({ ...request, diagnostics: diagnostics.value, files, rules: selected });
};

const runInFreshWorkspace = (
  request: OxlintRequest,
): Result<readonly OxlintSite[], RunnerFailure> => {
  const ran = runInFreshDirectory({
    parent: request.resolveFrom,
    prefix: ".hone-oxlint-",
    use: (folder) => runInWorkspace({ ...request, folder }),
  });
  return ran.outcome === "failed"
    ? mapWorkspaceFailureToRunnerFailure({ failure: ran.error })
    : ran;
};

export const runOxlint: RunOxlint = async (request) =>
  request.sources.length === 0 || request.rules.length === 0
    ? { outcome: "ok", value: [] }
    : runInFreshWorkspace(request);
