import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";
import { readToolRuleContent } from "../tool-catalogue.ts";
import { mapContentToEngineChecks } from "./engine-checks.ts";

export const mapToolCatalogueToEngineChecks = (
  request: Parameters<typeof readToolRuleContent>[0],
): Result<readonly EngineCheck[], RunLoadFailure> => {
  const content = readToolRuleContent(request);
  if (content.outcome === "failed") {
    return content;
  }
  const checks = mapContentToEngineChecks({ content: content.value.tool });
  return checks.outcome === "failed"
    ? { outcome: "failed", error: { context: "catalogue", failure: checks.error } }
    : checks;
};
