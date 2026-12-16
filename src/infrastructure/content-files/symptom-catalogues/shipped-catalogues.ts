import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { readVersionOneClauses } from "../../upgrade/version-one-clauses/read-version-one-clauses.ts";
import { readBoundCatalogue } from "./bound-catalogue.ts";

export const readShippedCatalogues = (request: {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
}): Result<readonly UpgradeCatalogue[], LoadFailure> => {
  const source = {
    fileText: request.fileText,
    directory: request.directory,
    path: request.path,
    ruleSetRoot: request.installRoot,
    ruleSet: TOOL_RULE_SET,
    installRoot: request.installRoot,
  };
  const holding = readBoundCatalogue({ ...source, inheritedRecordKinds: [] });
  if (holding.outcome === "failed") {
    return holding;
  }
  if (holding.value.held === "none") {
    return {
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: request.path.join({
          segments: [request.installRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
        }),
        detail: "the install holds no symptom catalogue",
      },
    };
  }
  const clauses = readVersionOneClauses(source);
  return clauses.outcome === "failed"
    ? clauses
    : {
        outcome: "ok",
        value: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: holding.value.catalogue,
            versionOneClauses: clauses.value,
          },
        ],
      };
};
