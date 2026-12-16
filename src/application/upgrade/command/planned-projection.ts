import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import { answeredFilesOf } from "../../../domain/records/answering/answered-files.ts";
import type {
  RecordsAtBase,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { MappedRecordsDocument } from "../../../domain/records/upgrade/records-mapping.ts";
import { createRunFailure } from "../../../domain/report/run-failure.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { CheckedTree } from "../../../domain/repository/checked-tree.ts";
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
import { mapCataloguesToEngineChecks } from "../../run/engines/engine-checks.ts";
import { projectNamedEngines } from "../../run/engines/named-engines-run.ts";
import {
  listRuleSetCatalogues,
  mapSettingsToCatalogue,
  type NamedSettingsReading,
  readNamedSettingsFile,
} from "../../run/settings/read-settings.ts";
import { toolCatalogueOf } from "../../run/tool-catalogue.ts";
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
    sources: request.settingsSourcesOf(at),
    readPiece: request.checkPieceSourceOf(at),
    file: settings,
    path: SETTINGS_FILE_NAME,
  });
  return read.outcome === "failed"
    ? refusedBy({ failure: createRunFailure({ source: read.error }) })
    : read;
};

const recordsReadingFor = (request: {
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly documents: readonly MappedRecordsDocument[];
  readonly catalogue: SymptomCatalogue;
  readonly content: RecordsContent;
}): Result<RecordsReading, ProjectionFailure> => {
  const read = request.recordsReader.recordsReadingOf({
    documents: request.documents.map(({ file, version, records }) => ({
      file,
      document: { version, records },
    })),
    catalogue: request.catalogue,
    content: request.content,
    base: BASE_NOT_GIVEN,
  });
  return read.outcome === "failed"
    ? refusedBy({
        failure: createRunFailure({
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
  });
  return tree.outcome === "failed"
    ? refusedBy({ failure: createRunFailure({ source: tree.error }) })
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
    const catalogue = toolCatalogueOf({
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
    const effectiveCatalogue = mapSettingsToCatalogue({
      catalogue: catalogue.value,
      settings: planned.value,
    });
    const checks = mapCataloguesToEngineChecks({
      catalogues: listRuleSetCatalogues({ catalogue: catalogue.value, settings: planned.value }),
    });
    if (checks.outcome === "failed") {
      return refusedBy({ failure: { context: "shared", failure: checks.error } });
    }
    const records = recordsReadingFor({
      recordsReader: context.recordsReader,
      documents,
      catalogue: effectiveCatalogue,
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
        failure: createRunFailure({ source: projected.error }),
      });
    }
    return {
      outcome: "ok",
      value: planProjectionEntries(projected.value),
    };
  };
