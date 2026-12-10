import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { VersionTwoLoadFailure } from "../domain/report/load-failure.ts";
import type { Result } from "../domain/result.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import type { DeclaredRuleSet } from "../domain/settings/settings-file.ts";
import { ruleSetRootOf } from "../infrastructure/hone-config-file/rule-set-root.ts";
import {
  type MovedFile,
  readItemFactsMoves,
} from "../infrastructure/upgrade/item-facts/item-facts-moves.ts";

type ItemFactsPorts = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
};

type Moved = Result<readonly MovedFile[], VersionTwoLoadFailure>;

export const runItemFactsUpgrade = (request: {
  readonly ports: ItemFactsPorts;
  readonly located: RepositoryLocated;
  readonly ruleSets: readonly DeclaredRuleSet[];
}): Moved => {
  const { ports, located } = request;
  const moves = everyOk({
    entries: request.ruleSets,
    resolve: (ruleSet): Moved => {
      const root = ruleSetRootOf({
        ruleSet: { name: ruleSet.name },
        ruleSets: request.ruleSets,
        repoRoot: located.repoRoot,
        installRoot: located.installRoot,
        path: ports.path,
      });
      return root.outcome === "failed"
        ? root
        : readItemFactsMoves({ ...ports, ruleSetRoot: root.value });
    },
  });
  if (moves.outcome === "failed") {
    return moves;
  }
  const files = moves.value.flat();
  const unwritten = files
    .map((file) => ports.fileText.write(file))
    .find((written) => written.outcome === "failed");
  return unwritten?.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-unwritable",
          path: unwritten.error.path,
          detail: unwritten.error.detail,
        },
      }
    : { outcome: "ok", value: files };
};
