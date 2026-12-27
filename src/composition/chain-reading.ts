import type { PathPort } from "../application/ports/host/path-port.ts";
import { readSettledCatalogue, type VersionTwoStages } from "../application/run/version-two-run.ts";
import type { ChainUnheld } from "../domain/language-layer/chain-unheld.ts";
import type { ChainUnread } from "../domain/language-layer/chain-unread.ts";
import type { PublishedChain } from "../domain/language-layer/published-chain.ts";
import { type Chain, mapNameToChains } from "../domain/language-layer/rule-chain.ts";
import type { RuleSetsInEffect } from "../domain/language-layer/rule-sets-in-effect.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { Result } from "../domain/result.ts";
import { mapRuleChainsToPublishedChains } from "./published-chains.ts";
import { createRepositoryLocated, mapLocatedToLocations } from "./version-two-repository.ts";
import type { VersionTwoLocations } from "./version-two-stages.ts";

export type CatalogueStages = Pick<VersionTwoStages, "catalogue" | "settings">;

export type CatalogueStagesOver = (request: {
  readonly locations: VersionTwoLocations;
}) => CatalogueStages;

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

const mapChainsToPublished = (request: {
  readonly catalogueChains: CatalogueChains;
}): Result<readonly PublishedChain[], ChainUnheld> => {
  const { content, chains } = request.catalogueChains;
  return chains.outcome === "failed"
    ? chains
    : { outcome: "ok", value: mapRuleChainsToPublishedChains({ content, chains: chains.value }) };
};

export const readChains = (request: {
  readonly path: PathPort;
  readonly catalogueStagesOver: CatalogueStagesOver;
  readonly moduleUrl: string;
  readonly repo: string;
  readonly name: string;
}): Result<readonly PublishedChain[], ChainUnheld | ChainUnread> => {
  const located = createRepositoryLocated({
    path: request.path,
    moduleUrl: request.moduleUrl,
    repo: request.repo,
    entry: "api",
  });
  if (located.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "chain-not-read", failure: { kind: "load-failed", failure: located.error } },
    };
  }
  const read = readCatalogueChains({
    stages: request.catalogueStagesOver({
      locations: mapLocatedToLocations({ located: located.value, moduleUrl: request.moduleUrl }),
    }),
    name: request.name,
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "chain-not-read",
          failure: { kind: "run-load-failed", failure: read.error },
        },
      }
    : mapChainsToPublished({ catalogueChains: read.value });
};
