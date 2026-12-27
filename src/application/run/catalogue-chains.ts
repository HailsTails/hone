import type { ChainUnheld } from "../../domain/language-layer/chain-unheld.ts";
import { type Chain, mapNameToChains } from "../../domain/language-layer/rule-chain.ts";
import type { RuleSetsInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { Result } from "../../domain/result.ts";
import { readSettledCatalogue, type VersionTwoStages } from "./version-two-run.ts";

export type CatalogueStages = Pick<VersionTwoStages, "catalogue" | "settings">;

export type CatalogueChains = {
  readonly content: RuleSetsInEffect;
  readonly chains: Result<readonly Chain[], ChainUnheld>;
};

export const readCatalogueChains = (request: {
  readonly stages: CatalogueStages;
  readonly name: string;
}): Result<CatalogueChains, RunLoadFailure> => {
  const settled = readSettledCatalogue(request);
  if (settled.outcome === "failed") {
    return settled;
  }
  const { content } = settled.value;
  return {
    outcome: "ok",
    value: { content, chains: mapNameToChains({ content, name: request.name }) },
  };
};
