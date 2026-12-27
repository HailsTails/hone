import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { ModuleExtension } from "../../../application/ports/host/module-extension.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { Held, LocatedPieceFile } from "../../../application/ports/upgrade/rule-set-files.ts";
import type { AddressedCheck } from "../../../domain/language-layer/check-address-text.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import type { DisciplineId } from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import { createRunnerModuleSegments } from "../../node/modules/install-layout.ts";
import { readHeldDiscipline } from "./held-discipline.ts";
import { readInstallChecks } from "./install-checks.ts";
import { readLocatedPieceFile } from "./located-piece-file.ts";
import { pieceFilePath } from "./version-one-rule-set-reader.ts";

export type HeldResult<File> = Result<Held<File>, UpgradeReadFailure>;

export type RuleSetFiles = {
  readonly discipline: (request: {
    readonly ruleSetRoot: AbsolutePath;
    readonly installRoot: AbsolutePath;
    readonly discipline: DisciplineId;
  }) => HeldResult<DisciplineFile>;
  readonly piece: (request: {
    readonly ruleSetRoot: AbsolutePath;
    readonly installRoot: AbsolutePath;
    readonly discipline: DisciplineFile;
    readonly mechanism: EngineId;
  }) => HeldResult<LocatedPieceFile>;
  readonly checks: (request: {
    readonly installRoot: AbsolutePath;
    readonly clause: ClauseAddress;
  }) => Result<readonly AddressedCheck[], UpgradeReadFailure>;
  readonly runner: (request: {
    readonly installRoot: AbsolutePath;
    readonly mechanism: EngineId;
    readonly moduleExtension: ModuleExtension;
  }) => "present" | "absent";
};

const readHeldFile = <File>(request: {
  readonly presence: "present" | "absent";
  readonly read: () => Result<File, UpgradeReadFailure>;
}): HeldResult<File> => {
  if (request.presence === "absent") {
    return { outcome: "ok", value: { held: "absent" } };
  }
  const read = request.read();
  return read.outcome === "failed"
    ? read
    : { outcome: "ok", value: { held: "present", file: read.value } };
};

export const createRuleSetFiles = (options: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
}): RuleSetFiles => ({
  discipline: ({ ruleSetRoot, installRoot, discipline }) =>
    readHeldDiscipline({
      fileText: options.fileText,
      path: options.path,
      ruleSetRoot,
      installRoot,
      discipline,
    }),
  piece: ({ ruleSetRoot, installRoot, discipline, mechanism }) => {
    const location = {
      path: options.path,
      ruleSetRoot,
      installRoot,
      discipline: discipline.id,
      mechanism,
    };
    return readHeldFile({
      presence:
        ruleSetRoot === installRoot
          ? "present"
          : options.fileText.exists({ path: pieceFilePath(location) }),
      read: () => readLocatedPieceFile({ ...location, fileText: options.fileText, discipline }),
    });
  },
  checks: ({ installRoot, clause }) =>
    createRuleSetFacts(clause).checks === "built-in"
      ? readInstallChecks({ fileText: options.fileText, path: options.path, installRoot, clause })
      : { outcome: "ok", value: [] },
  runner: ({ installRoot, mechanism, moduleExtension }) =>
    options.fileText.exists({
      path: options.path.join({
        segments: createRunnerModuleSegments({ installRoot, engine: mechanism, moduleExtension }),
      }),
    }),
});
