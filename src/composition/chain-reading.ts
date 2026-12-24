import type { PathPort } from "../application/ports/host/path-port.ts";
import { readSettledCatalogue, type VersionTwoStages } from "../application/run/version-two-run.ts";
import {
  type Chain,
  type ChainReadingFailure,
  type ChainUnheld,
  mapNameToChains,
} from "../domain/language-layer/rule-chain.ts";
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { Result } from "../domain/result.ts";
import { mapRunLoadFailureToLines } from "../infrastructure/printed-report/load-failures/load-failure-lines.ts";
import { mapLoadFailureToDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";
import { createRepositoryLocated, mapLocatedToLocations } from "./version-two-repository.ts";
import type { VersionTwoLocations } from "./version-two-stages.ts";

export type CatalogueStages = Pick<VersionTwoStages, "catalogue" | "settings">;

export type CatalogueStagesOver = (request: {
  readonly locations: VersionTwoLocations;
}) => CatalogueStages;

export type CatalogueChains = {
  readonly catalogue: SymptomCatalogue;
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
  const { catalogue } = settled.value.content;
  return {
    outcome: "ok",
    value: { catalogue, chains: mapNameToChains({ catalogue, name: request.name }) },
  };
};

export const readChains = (request: {
  readonly path: PathPort;
  readonly catalogueStagesOver: CatalogueStagesOver;
  readonly moduleUrl: string;
  readonly repo: string;
  readonly name: string;
}): Result<readonly Chain[], ChainReadingFailure> => {
  const located = createRepositoryLocated({
    path: request.path,
    moduleUrl: request.moduleUrl,
    repo: request.repo,
    entry: "api",
  });
  if (located.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "chain-not-read", detail: mapLoadFailureToDetail({ failure: located.error }) },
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
          detail: mapRunLoadFailureToLines({ failure: read.error, upgradeCommand: undefined }).join(
            "\n",
          ),
        },
      }
    : read.value.chains;
};
