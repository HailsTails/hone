import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../../../application/ports/symptom-catalogue-repository.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type {
  CatalogueHolding,
  ContentHolding,
  RecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/clause-address-types.ts";
import { createChecks, type EngineBindings } from "../../../domain/rule-set/engine-bindings.ts";
import { createEngineBindingsRepository } from "../../engines/piece-engines.ts";
import { createSymptomCatalogueRepository } from "./read-symptom-catalogue.ts";

type BoundCatalogueSource = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
  readonly installRoot: AbsolutePath;
  readonly inheritedRecordKinds: readonly RecordKind[];
};

const mapHoldingToBound = (request: {
  readonly holding: ContentHolding;
  readonly bindings: EngineBindings;
}): Result<CatalogueHolding, string> => {
  if (request.holding.held === "none") {
    return { outcome: "ok", value: request.holding };
  }
  const { content } = request.holding;
  const checks = createChecks({ checks: content.checks, bindings: request.bindings });
  return checks.outcome === "failed"
    ? checks
    : {
        outcome: "ok",
        value: { held: "catalogue", catalogue: { ...content, checks: checks.value } },
      };
};

export const readBoundCatalogue = (
  source: BoundCatalogueSource,
): Result<CatalogueHolding, VersionTwoLoadFailure> => {
  const holding = createSymptomCatalogueRepository(source).read({});
  if (holding.outcome === "failed") {
    return holding;
  }
  const checks = holding.value.held === "catalogue" ? holding.value.content.checks : [];
  const bindings = createEngineBindingsRepository(source).read({ checks });
  if (bindings.outcome === "failed") {
    return bindings;
  }
  const bound = mapHoldingToBound({ holding: holding.value, bindings: bindings.value });
  return bound.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: source.path.join({ segments: [source.ruleSetRoot, ...SYMPTOM_CATALOGUE_SEGMENTS] }),
          detail: bound.error,
        },
      }
    : bound;
};

export const createBoundCatalogueOf = (options: {
  readonly directory: DirectoryPort;
}): BoundCatalogueOf => {
  const boundCatalogueOf: BoundCatalogueOf = (request) =>
    readBoundCatalogue({ ...request, directory: options.directory });
  return boundCatalogueOf;
};
