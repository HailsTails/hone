import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../../../../node/file-system/file-system-port.ts";
import { runInFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapTemporaryDirectoryFailureToText } from "../../../../printed-report/temporary-directory-failure-text.ts";
import { mapRulesToTypeNeed, type SelectedOxlintRule } from "../selected-rule.ts";
import { createMeasurementConfiguration } from "./measurement-configuration.ts";
import { runOxlintProcess, mapDiagnosticsToSites, type OxlintSite } from "./oxlint-diagnostics.ts";
import { disableInspection } from "./oxlint-directives.ts";

const path = createDefaultPathPort({});
const directories = createDefaultDirectoryPort({});
const text = createDefaultFileTextPort({});
const CONFIGURATION = ".oxlintrc.json";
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
const NO_FAILURE: Result<null, RunnerFailure> = { outcome: "ok", value: null };

export type RunOxlint = (request: {
  readonly cli: string;
  readonly resolveFrom: AbsolutePath;
  readonly rules: readonly SelectedOxlintRule[];
  readonly sources: readonly { readonly fileName: string; readonly source: string }[];
}) => Promise<Result<readonly OxlintSite[], RunnerFailure>>;

const write = (request: {
  readonly folder: AbsolutePath;
  readonly file: string;
  readonly contents: string;
}): Result<null, RunnerFailure> => {
  const written = text.write({
    path: path.join({ segments: [request.folder, request.file] }),
    text: request.contents,
  });
  return written.outcome === "failed"
    ? createToolFailure({ detail: written.error.detail })
    : NO_FAILURE;
};

const writeEach = (request: {
  readonly folder: AbsolutePath;
  readonly sources: ReadonlyMap<string, Buffer>;
}): Result<null, RunnerFailure> =>
  [...request.sources].reduce<Result<null, RunnerFailure>>(
    (previous, [file, source]) =>
      previous.outcome === "failed"
        ? previous
        : write({ folder: request.folder, file, contents: source.toString() }),
    NO_FAILURE,
  );

const createDirectory = (folder: string): Result<null, RunnerFailure> => {
  if (!isAbsolutePath(folder))
    return createToolFailure({ detail: `Expected an absolute path: ${folder}` });
  const created = directories.create({ path: folder });
  return created.outcome === "failed"
    ? createToolFailure({ detail: created.error.detail })
    : NO_FAILURE;
};

const createSourceDirectories = (request: {
  readonly folder: AbsolutePath;
  readonly files: readonly string[];
}): Result<null, RunnerFailure> =>
  request.files.reduce<Result<null, RunnerFailure>>(
    (previous, file) =>
      previous.outcome === "failed"
        ? previous
        : createDirectory(
            path.directoryOf({ path: path.join({ segments: [request.folder, file] }) }),
          ),
    NO_FAILURE,
  );

type OxlintRequest = Parameters<RunOxlint>[0];

const runInWorkspace = (
  request: OxlintRequest & { readonly folder: AbsolutePath },
): Result<readonly OxlintSite[], RunnerFailure> => {
  const files = request.sources.map(
    ({ fileName }, index) => `sources/${index}/${fileName.split("/").at(-1)}`,
  );
  const sources = new Map(
    files.map((file, index) => [file, Buffer.from(request.sources[index].source)]),
  );
  const invocation = {
    cli: request.cli,
    folder: request.folder,
    files,
    config: CONFIGURATION,
    targets: ["sources"],
  };
  const categories = write({
    folder: request.folder,
    file: CONFIGURATION,
    contents: JSON.stringify({ categories: CATEGORIES }),
  });
  if (categories.outcome === "failed") return categories;
  const directoriesMade = createSourceDirectories({ folder: request.folder, files });
  if (directoriesMade.outcome === "failed") return directoriesMade;
  const sourcesWritten = writeEach({ folder: request.folder, sources });
  if (sourcesWritten.outcome === "failed") return sourcesWritten;
  const withDisablesRemoved = disableInspection.createSourcesWithoutDisables({
    ...invocation,
    sources,
  });
  if (withDisablesRemoved.outcome === "failed") return withDisablesRemoved;
  const strippedWritten = writeEach({ folder: request.folder, sources: withDisablesRemoved.value });
  if (strippedWritten.outcome === "failed") return strippedWritten;
  const measurement = createMeasurementConfiguration(request.rules);
  const measurementWritten = write({
    folder: request.folder,
    file: CONFIGURATION,
    contents: JSON.stringify(measurement),
  });
  if (measurementWritten.outcome === "failed") return measurementWritten;
  const typeNeed = mapRulesToTypeNeed(request.rules);
  if (typeNeed === "needs-types") {
    const tsconfigWritten = write({
      folder: request.folder,
      file: "tsconfig.json",
      contents: JSON.stringify(EXAMPLE_TSCONFIG),
    });
    if (tsconfigWritten.outcome === "failed") return tsconfigWritten;
  }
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
  if (ran.outcome === "ok") return ran;
  const { error } = ran;
  return error.kind === "temporary-directory-failed"
    ? createToolFailure({ detail: mapTemporaryDirectoryFailureToText({ failure: error.failure }) })
    : { outcome: "failed", error };
};

export const runOxlint: RunOxlint = async (request) =>
  request.sources.length === 0 || request.rules.length === 0
    ? { outcome: "ok", value: [] }
    : runInFreshWorkspace(request);
