import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../../../../node/file-system/file-system-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapTemporaryDirectoryFailureToText } from "../../../../printed-report/temporary-directory-failure-text.ts";
import type { SelectedOxlintRule } from "../selected-rule.ts";
import { createMeasurementConfiguration } from "./measurement-configuration.ts";
import { runOxlintProcess, mapDiagnosticsToSites, type OxlintSite } from "./oxlint-diagnostics.ts";
import { disableInspection } from "./oxlint-directives.ts";

const path = createDefaultPathPort({});
const directories = createDefaultDirectoryPort({});
const tree = createDefaultDirectoryTreePort();
const text = createDefaultFileTextPort({});
const CONFIGURATION = ".oxlintrc.json";
const CATEGORIES = { correctness: "off" };
const WRITTEN: Result<null, RunnerFailure> = { outcome: "ok", value: null };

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
    : WRITTEN;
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
    WRITTEN,
  );

const createDirectory = (folder: string): Result<null, RunnerFailure> => {
  if (!isAbsolutePath(folder))
    return createToolFailure({ detail: `Expected an absolute path: ${folder}` });
  const created = directories.create({ path: folder });
  return created.outcome === "failed"
    ? createToolFailure({ detail: created.error.detail })
    : WRITTEN;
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
    WRITTEN,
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
  const selected = Object.keys(measurement.rules);
  const diagnostics = runOxlintProcess({
    ...invocation,
    purpose: "lint",
    options: [],
    rules: selected.length,
  });
  return diagnostics.outcome === "failed"
    ? diagnostics
    : mapDiagnosticsToSites({ ...request, diagnostics: diagnostics.value, files, rules: selected });
};

const runCaught = (
  request: OxlintRequest & { readonly folder: AbsolutePath },
): Result<readonly OxlintSite[], RunnerFailure> => {
  try {
    return runInWorkspace(request);
  } catch (thrown) {
    return createToolFailure({ detail: failureDetailOf({ thrown }) });
  }
};

const runInFreshDirectory = (
  request: OxlintRequest,
): Result<readonly OxlintSite[], RunnerFailure> => {
  const fresh = createFreshDirectory({ parent: request.resolveFrom, prefix: ".hone-oxlint-" });
  if (fresh.outcome === "failed") {
    return createToolFailure({
      detail: mapTemporaryDirectoryFailureToText({ failure: fresh.error }),
    });
  }
  const ran = runCaught({ ...request, folder: fresh.value });
  const removed = tree.remove({ path: fresh.value });
  if (ran.outcome === "failed") return ran;
  return removed.outcome === "failed" ? createToolFailure({ detail: removed.error.detail }) : ran;
};

export const runOxlint: RunOxlint = async (request) =>
  request.sources.length === 0 || request.rules.length === 0
    ? { outcome: "ok", value: [] }
    : runInFreshDirectory(request);
