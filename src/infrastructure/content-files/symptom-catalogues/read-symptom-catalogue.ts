import type { ReadCatalogueAdditions } from "../../../application/ports/catalogue-additions.ts";
import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { SymptomCatalogueRepository } from "../../../application/ports/symptom-catalogue-repository.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import type { CheckNames } from "../../../domain/language-layer/check-address-text.ts";
import type {
  ContentHolding,
  RecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { mapRecipeToSplit } from "../../upgrade/rule-set-items/split-recipe.ts";
import { createItemRoot } from "../item-folders/item-root.ts";
import { createItemFolderCatalogueRepository } from "../item-folders/read-item-folder-catalogue.ts";
import { readCheckForms } from "../rule-sets/installed-pieces.ts";

type CatalogueSource = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
  readonly installRoot: AbsolutePath;
  readonly inheritedRecordKinds: readonly RecordKind[];
  readonly readAdditions: ReadCatalogueAdditions;
};

const VERSION_ONE_RULE_FILE = "discipline.json";

export const versionOneRuleFilesOf = (request: {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly itemRoot: AbsolutePath;
}): Result<readonly string[], CatalogueReadFailure> => {
  const entries = request.directory.list({ path: request.itemRoot });
  if (entries.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: entries.error.path, detail: entries.error.detail },
    };
  }
  return {
    outcome: "ok",
    value: entries.value.flatMap((entry) => {
      const path = request.path.join({
        segments: [request.itemRoot, entry.name, VERSION_ONE_RULE_FILE],
      });
      return entry.kind === "directory" && request.fileText.exists({ path }) === "present"
        ? [path]
        : [];
    }),
  };
};

const refusedWhenVersionOne = (
  request: CatalogueSource & {
    readonly itemRoot: AbsolutePath;
    readonly holding: ContentHolding;
  },
): Result<ContentHolding, CatalogueReadFailure> => {
  if (request.holding.held === "catalogue") {
    return { outcome: "ok", value: request.holding };
  }
  const files = versionOneRuleFilesOf(request);
  if (files.outcome === "failed") {
    return files;
  }
  return files.value.length > 0
    ? { outcome: "failed", error: { kind: "rule-set-not-upgraded", path: request.ruleSetRoot } }
    : { outcome: "ok", value: request.holding };
};

const readSymptomCatalogue = (
  request: CatalogueSource,
): Result<ContentHolding, CatalogueReadFailure> => {
  const itemRoot = createItemRoot(request);
  if (request.fileText.exists({ path: itemRoot }) === "absent") {
    return { outcome: "ok", value: { held: "none" } };
  }
  const additions = request.readAdditions(request);
  if (additions.outcome === "failed") {
    return additions;
  }
  const beside = {
    ...additions.value,
    readCheckForms: (check: CheckNames) => readCheckForms({ ...request, check }),
  };
  const holding = createItemFolderCatalogueRepository({
    fileText: request.fileText,
    directory: request.directory,
    path: request.path,
    root: itemRoot,
    ruleSet: request.ruleSet,
    beside,
    mapRecipeToSplit,
    inheritedRecordKinds: request.inheritedRecordKinds,
  }).read();
  return holding.outcome === "failed"
    ? holding
    : refusedWhenVersionOne({ ...request, itemRoot, holding: holding.value });
};

export const createSymptomCatalogueRepository = (
  options: CatalogueSource,
): SymptomCatalogueRepository => ({
  read: () => readSymptomCatalogue(options),
});
