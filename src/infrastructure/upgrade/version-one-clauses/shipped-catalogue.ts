import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { ToolUpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { readBoundCatalogue } from "../../content-files/symptom-catalogues/bound-catalogue.ts";
import { readVersionOneClauses } from "./read-version-one-clauses.ts";
import { readVersionOneAdditions } from "./version-one-additions.ts";

export const readShippedCatalogue = (request: {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
}): Result<ToolUpgradeCatalogue, UpgradeReadFailure> => {
  const source = {
    fileText: request.fileText,
    directory: request.directory,
    path: request.path,
    ruleSetRoot: request.installRoot,
    ruleSet: TOOL_RULE_SET,
    installRoot: request.installRoot,
  };
  const holding = readBoundCatalogue({
    ...source,
    inheritedRecordKinds: [],
    readAdditions: readVersionOneAdditions,
  });
  if (holding.outcome === "failed") {
    return holding;
  }
  if (holding.value.held === "none") {
    return {
      outcome: "failed",
      error: {
        kind: "symptom-catalogue-absent",
        path: request.path.join({
          segments: [request.installRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
        }),
      },
    };
  }
  const clauses = readVersionOneClauses(source);
  return clauses.outcome === "failed"
    ? clauses
    : {
        outcome: "ok",
        value: { catalogue: holding.value.catalogue, versionOneClauses: clauses.value },
      };
};
