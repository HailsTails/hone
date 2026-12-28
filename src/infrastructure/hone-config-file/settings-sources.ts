import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { ModuleExtension } from "../../application/ports/host/module-extension.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type {
  CheckPieceSource,
  SettingsDocument,
  SettingsFileText,
  SettingsSources,
} from "../../application/ports/settings-sources.ts";
import type { FileReadFailure } from "../../domain/content-files/content-file-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { SettingsFileFailure } from "../../domain/settings/settings-file-failure.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import { mapTextToJson } from "../content-files/parsed-json.ts";
import { mapNamedPieceToCheckPiece, readNamedPiece } from "../engines/named-piece.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { createRunnerModuleSegments } from "../node/modules/install-layout.ts";
import { mapRuleSetToRoot } from "./rule-set-root.ts";

type SourcesOptions = {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
};

type SettingsFileReadFailure = SettingsFileFailure | FileReadFailure;

const createFailedRead = (
  error: SettingsFileReadFailure,
): { readonly outcome: "failed"; readonly error: SettingsFileReadFailure } => ({
  outcome: "failed",
  error,
});

export const readSettingsFileText = (
  request: Pick<SourcesOptions, "fileText" | "path" | "repoRoot">,
): Result<SettingsFileText, SettingsFileReadFailure> => {
  const path = request.path.join({ segments: [request.repoRoot, SETTINGS_FILE_NAME] });
  if (request.fileText.exists({ path }) === "absent") {
    return createFailedRead({ kind: "config-absent", repo: request.repoRoot });
  }
  const text = request.fileText.read({ path });
  if (text.outcome === "failed") {
    return createFailedRead({ kind: "file-unreadable", path, detail: text.error.detail });
  }
  const document = mapTextToJson({ text: text.value });
  return document.outcome === "failed"
    ? createFailedRead({ kind: "file-malformed", path, detail: document.error })
    : { outcome: "ok", value: { path, text: text.value, document: document.value } };
};

export const readSettingsDocument = (
  request: Pick<SourcesOptions, "fileText" | "path" | "repoRoot">,
): Result<SettingsDocument, SettingsFileReadFailure> => {
  const read = readSettingsFileText(request);
  return read.outcome === "failed"
    ? read
    : { outcome: "ok", value: { path: read.value.path, document: read.value.document } };
};

export const createSettingsSources = (options: SourcesOptions): SettingsSources => ({
  settingsFile: () => readSettingsDocument(options),
  ruleSetRoot: (request) =>
    mapRuleSetToRoot({
      ruleSet: request.ruleSet,
      ruleSets: request.ruleSets,
      repoRoot: options.repoRoot,
      installRoot: options.installRoot,
      path: options.path,
    }),
});

export const createCheckPieceSource =
  (options: Omit<SourcesOptions, "repoRoot">): CheckPieceSource =>
  (request) => {
    const runnerPath = options.path.join({
      segments: createRunnerModuleSegments({
        installRoot: options.installRoot,
        engine: request.engine,
        moduleExtension: options.moduleExtension,
      }),
    });
    if (options.fileText.exists({ path: runnerPath }) === "absent") {
      return { outcome: "failed", error: { kind: "engine-missing", engine: request.engine } };
    }
    const piece = readNamedPiece({
      ...options,
      ...request.names,
      ruleSetRoot: request.ruleSetRoot,
      engine: request.engine,
    });
    if (piece.outcome === "failed") return piece;
    return {
      outcome: "ok",
      value: mapNamedPieceToCheckPiece({ engine: request.engine, piece: piece.value }),
    };
  };

export const SETTINGS_FILE = repoPathSchema.parse(SETTINGS_FILE_NAME);
