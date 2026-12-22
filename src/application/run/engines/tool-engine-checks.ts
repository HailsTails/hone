import { createToolRuleSetInEffect } from "../../../domain/language-layer/rule-sets-in-effect.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";
import { toolCatalogueOf } from "../tool-catalogue.ts";
import { mapContentToEngineChecks } from "./engine-checks.ts";

export const mapToolCatalogueToEngineChecks = (
  request: Parameters<typeof toolCatalogueOf>[0],
): Result<readonly EngineCheck[], RunLoadFailure> => {
  const catalogue = toolCatalogueOf(request);
  if (catalogue.outcome === "failed") {
    return catalogue;
  }
  const checks = mapContentToEngineChecks({
    content: createToolRuleSetInEffect({ tool: catalogue.value }),
  });
  return checks.outcome === "failed"
    ? { outcome: "failed", error: { context: "shared", failure: checks.error } }
    : checks;
};
