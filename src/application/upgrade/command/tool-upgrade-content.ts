import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import {
  createVersionOneContent,
  listToolCheckAddresses,
  type ToolUpgradeCatalogue,
  type UpgradeCatalogue,
  type VersionOneContent,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { UpgradeReadFailure } from "../../../domain/report/upgrade/upgrade-read-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { TeamRuleSetsRequest } from "../../ports/upgrade/version-one-team-layout.ts";
import {
  type CatalogueReading,
  createToolRuleContent,
  type ToolRuleContent,
} from "../../run/tool-catalogue.ts";

export type ToolUpgradeContent = {
  readonly ruleContent: ToolRuleContent;
  readonly toolRecordKinds: readonly RecordKind[];
  readonly toolChecks: readonly CheckAddressText[];
  readonly readVersionOneContent: (
    request: Omit<TeamRuleSetsRequest, "toolRecordKinds">,
  ) => Result<VersionOneContent, UpgradeReadFailure>;
};

export type UpgradeCatalogueReads = CatalogueReading & {
  readonly readToolCatalogue: () => Result<ToolUpgradeCatalogue, UpgradeReadFailure>;
  readonly readTeamCatalogues: (
    request: TeamRuleSetsRequest,
  ) => Result<readonly UpgradeCatalogue[], UpgradeReadFailure>;
};

export const readToolUpgradeContent = (
  request: UpgradeCatalogueReads,
): Result<ToolUpgradeContent, UpgradeReadFailure> => {
  const tool = request.readToolCatalogue();
  if (tool.outcome === "failed") {
    return tool;
  }
  const toolRecordKinds = tool.value.catalogue.recordKinds;
  return {
    outcome: "ok",
    value: {
      ruleContent: createToolRuleContent({ ...request, tool: tool.value.catalogue }),
      toolRecordKinds,
      toolChecks: listToolCheckAddresses({ tool: tool.value }),
      readVersionOneContent: ({ selection }) => {
        const teams = request.readTeamCatalogues({ selection, toolRecordKinds });
        return teams.outcome === "failed"
          ? teams
          : {
              outcome: "ok",
              value: createVersionOneContent({ tool: tool.value, teams: teams.value }),
            };
      },
    },
  };
};
