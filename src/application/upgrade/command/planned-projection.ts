import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import { answeredFilesOf } from "../../../domain/records/answering/answered-files.ts";
import type {
  RecordsAtBase,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { MappedRecordsDocument } from "../../../domain/records/upgrade/records-mapping.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { CheckedTree } from "../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProjectionEntry } from "../../../domain/runner/checks-run-report.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { CommandRequest } from "../../ports/command-request.ts";
import type { NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { DirectoryPort } from "../../ports/file-system/directory-port.ts";
import { moduleExtensionOf } from "../../ports/host/module-extension.ts";
import type { RecordsContent, RecordsReader } from "../../ports/records/records-reader.ts";
import type { CheckPieceSourceOf, SettingsSourcesOf } from "../../ports/settings-sources.ts";
import type {
  SettingsFileFormat,
  VersionTwoSettingsFile,
} from "../../ports/settings/settings-file-format.ts";
import type { BoundCatalogueOf } from "../../ports/symptom-catalogue-repository.ts";
import type { ProjectionFailure } from "../../ports/upgrade/plan-refusal.ts";
import { readCheckedTree } from "../../run/checked-tree-of.ts";
import { mapContentToEngineChecks } from "../../run/engines/engine-checks.ts";
import { projectNamedEngines } from "../../run/engines/named-engines-run.ts";
import {
  type NamedSettingsReading,
  readNamedSettingsFile,
} from "../../run/settings/read-settings.ts";
import { readToolCatalogue } from "../../run/tool-catalogue.ts";
import type { PlannedProjection, ProjectionFilesOf } from "../proof/upgrade-plan.ts";

const BASE_NOT_GIVEN: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

export type PlannedProjectionPorts = {
  readonly directory: DirectoryPort;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly boundCatalogueOf: BoundCatalogueOf;
  readonly settingsFormat: SettingsFileFormat;
  readonly settingsSourcesOf: SettingsSourcesOf;
  readonly checkPieceSourceOf: CheckPieceSourceOf;
  readonly namedEngine: NamedEnginePort;
};

type Context = PlannedProjectionPorts & {
  readonly command: Pick<CommandRequest, "fileText" | "git" | "moduleUrl" | "modules" | "path">;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly settingsFile: RepoPath;
};

const refusedBy = (request: {
  readonly failure: RunLoadFailure;
}): Result<never, ProjectionFailure> => ({
  outcome: "failed",
  error: { kind: "projection-failed", failure: request.failure },
});

const settingsReadingOf = (
  request: Context & {
    readonly settings: VersionTwoSettingsFile;
    readonly catalogue: SymptomCatalogue;
  },
): Result<NamedSettingsReading, ProjectionFailure> => {
  const { command, repoRoot, installRoot, settings, catalogue } = request;
  const at = {
    fileText: command.fileText,
    directory: request.directory,
    path: command.path,
    repoRoot,
    installRoot,
    moduleExtension: moduleExtensionOf({ moduleUrl: command.moduleUrl }),
    toolRecordKinds: catalogue.recordKinds,
  };
  const read = readNamedSettingsFile({
    catalogue,
    sources: request.settingsSourcesOf(at),
    readPiece: request.checkPieceSourceOf(at),
    file: settings,
    path: SETTINGS_FILE_NAME,
  });
  return read.outcome === "failed"
    ? refusedBy({ failure: createRunLoadFailure({ source: read.error }) })
    : read;
};

const recordsReadingFor = (request: {
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly documents: readonly MappedRecordsDocument[];
  readonly content: RecordsContent;
}): Result<RecordsReading, ProjectionFailure> => {
  const read = request.recordsReader.recordsReadingOf({
    documents: request.documents.map(({ file, version, records }) => ({
      file,
      document: { version, records },
    })),
    content: request.content,
    base: BASE_NOT_GIVEN,
  });
  return read.outcome === "failed"
    ? refusedBy({
        failure: createRunLoadFailure({
          source: { kind: "records-documents", refusals: read.error },
        }),
      })
    : read;
};

const readPlannedTree = (
  request: Context & { readonly settings: NamedSettingsReading },
): Result<CheckedTree, ProjectionFailure> => {
  const { command, repoRoot, settings } = request;
  const tree = readCheckedTree({
    git: command.git,
    fileText: command.fileText,
    path: command.path,
    repoRoot,
    excluded: settings.selection.excluded,
    fixtures: settings.conventions.fixtures,
    eslintConfigRoots: settings.selection.eslintConfigRoots,
    settingsFile: request.settingsFile,
  });
  return tree.outcome === "failed"
    ? refusedBy({ failure: createRunLoadFailure({ source: tree.error }) })
    : { outcome: "ok", value: tree.value.tree };
};

export const planProjectionEntries = (entries: readonly ProjectionEntry[]): PlannedProjection => ({
  entries,
  projections: entries
    .filter((entry) => entry.kind === "write")
    .filter(({ file }) => file.endsWith(".mjs"))
    .map(({ file, text }) => ({ file, text })),
});

export const createPlannedProjection =
  (context: Context): ProjectionFilesOf =>
  async ({ settings, documents }) => {
    const { command, repoRoot, installRoot } = context;
    const catalogue = readToolCatalogue({
      fileText: command.fileText,
      path: command.path,
      installRoot,
      boundCatalogueOf: context.boundCatalogueOf,
    });
    if (catalogue.outcome === "failed") {
      return refusedBy({ failure: catalogue.error });
    }
    const planned = settingsReadingOf({ ...context, settings, catalogue: catalogue.value });
    if (planned.outcome === "failed") {
      return planned;
    }
    const checks = mapContentToEngineChecks({ content: planned.value.content });
    if (checks.outcome === "failed") {
      return refusedBy({ failure: { context: "catalogue", failure: checks.error } });
    }
    const records = recordsReadingFor({
      recordsReader: context.recordsReader,
      documents,
      content: planned.value.content,
    });
    if (records.outcome === "failed") {
      return records;
    }
    const tree = readPlannedTree({ ...context, settings: planned.value });
    if (tree.outcome === "failed") {
      return tree;
    }
    const projected = await projectNamedEngines({
      checks: checks.value,
      settings: planned.value,
      answered: answeredFilesOf({ records: records.value.records }),
      tree: tree.value,
      repoRoot,
      installRoot,
      moduleExtension: moduleExtensionOf({ moduleUrl: command.moduleUrl }),
      path: command.path,
      modules: command.modules,
      engine: context.namedEngine,
    });
    if (projected.outcome === "failed") {
      return refusedBy({
        failure: createRunLoadFailure({ source: projected.error }),
      });
    }
    return {
      outcome: "ok",
      value: planProjectionEntries(projected.value),
    };
  };
