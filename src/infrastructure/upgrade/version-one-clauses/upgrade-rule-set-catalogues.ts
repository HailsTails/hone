import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import { readBoundCatalogue } from "../../content-files/symptom-catalogues/bound-catalogue.ts";
import { mapRuleSetToRoot } from "../../hone-config-file/rule-set-root.ts";
import { type TeamRuleSet, findUsedTeamRuleSets } from "../team-layout/version-one-team-layout.ts";
import { readVersionOneClauses } from "./read-version-one-clauses.ts";
import { readVersionOneAdditions } from "./version-one-additions.ts";

type Sources = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly selection: ConsumerSelectionFile;
  readonly toolRecordKinds: readonly RecordKind[];
};

const readTeamUpgradeCatalogue = (
  request: Sources & { readonly ruleSet: TeamRuleSet },
): Result<readonly UpgradeCatalogue[], UpgradeReadFailure> => {
  const ruleSet = { name: request.ruleSet.name };
  const root = mapRuleSetToRoot({ ...request, ruleSet, ruleSets: [request.ruleSet] });
  if (root.outcome === "failed") return root;
  const held = readBoundCatalogue({
    ...request,
    ruleSet,
    ruleSetRoot: root.value,
    inheritedRecordKinds: request.toolRecordKinds,
    readAdditions: readVersionOneAdditions,
  });
  if (held.outcome === "failed") return held;
  if (held.value.held === "none") return { outcome: "ok", value: [] };
  const clauses = readVersionOneClauses({ ...request, ruleSet, ruleSetRoot: root.value });
  if (clauses.outcome === "failed") return clauses;
  return {
    outcome: "ok",
    value: [{ ruleSet, catalogue: held.value.catalogue, versionOneClauses: clauses.value }],
  };
};

export const readUpgradeRuleSetCatalogues = (
  request: Sources,
): Result<readonly UpgradeCatalogue[], UpgradeReadFailure> => {
  const read = everyOk({
    entries: findUsedTeamRuleSets(request.selection),
    resolve: (ruleSet) => readTeamUpgradeCatalogue({ ...request, ruleSet }),
  });
  return read.outcome === "failed" ? read : { outcome: "ok", value: read.value.flat() };
};
