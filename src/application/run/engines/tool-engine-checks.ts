import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";
import { toolCatalogueOf } from "../tool-catalogue.ts";
import { mapCataloguesToEngineChecks } from "./engine-checks.ts";

export const mapToolCatalogueToEngineChecks = (
  request: Parameters<typeof toolCatalogueOf>[0],
): Result<readonly EngineCheck[], RunLoadFailure> => {
  const catalogue = toolCatalogueOf(request);
  if (catalogue.outcome === "failed") {
    return catalogue;
  }
  const checks = mapCataloguesToEngineChecks({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: catalogue.value }],
  });
  return checks.outcome === "failed"
    ? { outcome: "failed", error: { context: "shared", failure: checks.error } }
    : checks;
};
