import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { VersionTwoReadFailure } from "../domain/records/upgrade/upgrade-read-failure.ts";
import type { Result } from "../domain/result.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import type { DeclaredRuleSet } from "../domain/settings/settings-file.ts";
import { mapRuleSetToRoot } from "../infrastructure/hone-config-file/rule-set-root.ts";
import {
  type MovedFile,
  readItemMoves,
} from "../infrastructure/upgrade/rule-set-items/item-moves.ts";

type RuleSetItemsPorts = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
};

type Moved = Result<readonly MovedFile[], VersionTwoReadFailure>;

const writeMovedFile = (request: {
  readonly ports: Pick<RuleSetItemsPorts, "directory" | "fileText">;
  readonly file: MovedFile;
}): Result<MovedFile, VersionTwoReadFailure> => {
  const { file, ports } = request;
  const made = ports.directory.create({ path: file.folder });
  const written =
    made.outcome === "failed" ? made : ports.fileText.write({ path: file.path, text: file.text });
  return written.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-unwritable",
          path: written.error.path,
          detail: written.error.detail,
        },
      }
    : { outcome: "ok", value: file };
};

export const runRuleSetItemsUpgrade = (request: {
  readonly ports: RuleSetItemsPorts;
  readonly located: RepositoryLocated;
  readonly ruleSets: readonly DeclaredRuleSet[];
}): Moved => {
  const { ports, located } = request;
  const moves = everyOk({
    entries: request.ruleSets,
    resolve: (ruleSet): Moved => {
      const root = mapRuleSetToRoot({
        ruleSet: { name: ruleSet.name },
        ruleSets: request.ruleSets,
        repoRoot: located.repoRoot,
        installRoot: located.installRoot,
        path: ports.path,
      });
      return root.outcome === "failed"
        ? root
        : readItemMoves({ ...ports, ruleSetRoot: root.value });
    },
  });
  if (moves.outcome === "failed") {
    return moves;
  }
  return everyOk({
    entries: moves.value.flat(),
    resolve: (file) => writeMovedFile({ ports, file }),
  });
};
