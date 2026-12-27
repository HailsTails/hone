import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LocatedPieceFile } from "../../../application/ports/upgrade/rule-set-files.ts";
import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { PieceSettings } from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { mapTypedSettingDeclarationsToDeclared } from "../../../domain/settings/check-settings/typed-setting-declarations.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapCheckToVersionOneNamespace } from "../eslint-projection/version-one-plugins.ts";
import { readClausePiece, readInstalledNames } from "../version-one-clauses/clause-pieces.ts";
import { createPieceFolderSegments } from "./version-one-piece-folder.ts";
import { readPieceFile } from "./version-one-rule-set-reader.ts";

type PieceRequest = {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly mechanism: EngineId;
  readonly discipline: DisciplineFile;
};

type LocatedPieceEntry = LocatedPieceFile["clauses"][number];

const createVersionOneEslintSettings = (request: {
  readonly settings: PieceSettings;
  readonly check: CheckAddressText;
}): PieceSettings => {
  const { settings, check } = request;
  const pluginNamespace = mapCheckToVersionOneNamespace({ check });
  return pluginNamespace === undefined
    ? { ...settings, authoredCheck: check }
    : { ...settings, authoredCheck: check, pluginNamespace };
};

const readInstalledPieceFile = (
  request: PieceRequest,
): Result<LocatedPieceFile, UpgradeReadFailure> => {
  const names = readInstalledNames(request);
  if (names.outcome === "failed") {
    return names;
  }
  const clauses = everyOk({
    entries: request.discipline.clauses.filter(
      (clause) => clause.kind === "mechanical" && clause.mechanisms.includes(request.mechanism),
    ),
    resolve: ({ id }): Result<LocatedPieceEntry | undefined, UpgradeReadFailure> => {
      const installed = readClausePiece({
        ...request,
        names: names.value,
        clause: { ruleSet: TOOL_RULE_SET, discipline: request.discipline.id, clause: id },
      });
      if (installed.outcome === "failed") {
        return installed;
      }
      if (installed.value === undefined) {
        return { outcome: "ok", value: undefined };
      }
      const { pieceRoot, settings, declarations, editions } = installed.value.piece;
      const legacySettings =
        request.mechanism === "eslint"
          ? createVersionOneEslintSettings({ settings, check: installed.value.check })
          : settings;
      return {
        outcome: "ok",
        value: {
          clause: id,
          pieceRoot,
          settings: legacySettings,
          clauseSettings: mapTypedSettingDeclarationsToDeclared({ declarations }),
          editions,
        },
      };
    },
  });
  return clauses.outcome === "failed"
    ? clauses
    : {
        outcome: "ok",
        value: {
          version: 1,
          discipline: request.discipline.id,
          mechanism: request.mechanism,
          clauses: clauses.value.filter((entry) => entry !== undefined),
        },
      };
};

export const readLocatedPieceFile = (
  request: PieceRequest,
): Result<LocatedPieceFile, UpgradeReadFailure> => {
  if (request.ruleSetRoot === request.installRoot) {
    return readInstalledPieceFile(request);
  }
  const read = readPieceFile(request);
  if (read.outcome === "failed") {
    return read;
  }
  const pieceRoot = request.path.join({
    segments: createPieceFolderSegments({ ...request, discipline: request.discipline.id }),
  });
  return {
    outcome: "ok",
    value: { ...read.value, clauses: read.value.clauses.map((entry) => ({ ...entry, pieceRoot })) },
  };
};
