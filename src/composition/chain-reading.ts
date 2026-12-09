import type { PathPort } from "../application/ports/host/path-port.ts";
import { settledCatalogueOf, type VersionTwoStages } from "../application/run/version-two-run.ts";
import {
  type Chain,
  type ChainReadingFailure,
  mapNameToChains,
} from "../domain/language-layer/rule-chain.ts";
import type { Result } from "../domain/result.ts";
import { runLoadFailureLine } from "../infrastructure/printed-report/load-failures/load-failure-lines.ts";
import { loadFailureDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";
import { createRepositoryLocated, mapLocatedToLocations } from "./version-two-repository.ts";
import type { VersionTwoLocations } from "./version-two-stages.ts";

export type CatalogueStagesOver = (request: {
  readonly locations: VersionTwoLocations;
}) => Pick<VersionTwoStages, "catalogue" | "settings">;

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
      error: { kind: "chain-not-read", detail: loadFailureDetail({ failure: located.error }) },
    };
  }
  const settled = settledCatalogueOf({
    stages: request.catalogueStagesOver({
      locations: mapLocatedToLocations({ located: located.value, moduleUrl: request.moduleUrl }),
    }),
  });
  if (settled.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "chain-not-read",
        detail: runLoadFailureLine({ failure: settled.error, upgradeCommand: undefined }),
      },
    };
  }
  return mapNameToChains({ catalogue: settled.value.catalogue, name: request.name });
};
