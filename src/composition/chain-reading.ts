import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import { settledCatalogueOf } from "../application/run/version-two-run.ts";
import {
  type Chain,
  type ChainReadingFailure,
  mapNameToChains,
} from "../domain/language-layer/rule-chain.ts";
import type { Result } from "../domain/result.ts";
import { mapEntryToInstallRoot } from "../infrastructure/command-line/installation/install-root.ts";
import { runLoadFailureLine } from "../infrastructure/printed-report/load-failures/load-failure-lines.ts";
import { loadFailureDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";
import { repoRootOf } from "./version-two-repository.ts";
import { type CataloguePorts, createCatalogueStages } from "./version-two-stages.ts";

export const readChains = (request: {
  readonly ports: CataloguePorts;
  readonly moduleUrl: string;
  readonly repo: string;
  readonly name: string;
}): Result<readonly Chain[], ChainReadingFailure> => {
  const { path } = request.ports;
  const repoRoot = repoRootOf({ path, repo: request.repo });
  if (repoRoot.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "chain-not-read", detail: loadFailureDetail({ failure: repoRoot.error }) },
    };
  }
  const installRoot = mapEntryToInstallRoot({ path, moduleUrl: request.moduleUrl, entry: "api" });
  if (installRoot.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "chain-not-read", detail: loadFailureDetail({ failure: installRoot.error }) },
    };
  }
  const settled = settledCatalogueOf({
    stages: createCatalogueStages({
      ports: request.ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: moduleExtensionOf({ moduleUrl: request.moduleUrl }),
      },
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
