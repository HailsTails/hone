import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { Term } from "../../../domain/vocabulary/vocabulary.ts";
import { mapRecipeToSplit } from "../../upgrade/recipe-examples/split-recipe.ts";
import { absolutePathSchema } from "../absolute-path.ts";
import type { PlacedItem } from "../item-folders/item-document.ts";
import { TERM_FOLDER } from "../item-folders/item-identity.ts";
import { readFolderItems } from "../item-folders/read-folder-items.ts";

const TERM_LANGUAGE = "typescript";

const mapPlacedItemToTerms = (placed: PlacedItem): readonly Term[] =>
  placed.item.kind === "term" ? [{ ...placed.item.facts, name: placed.name }] : [];

export const readVocabularyTerms = (request: {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
}): Result<readonly Term[], VersionTwoLoadFailure> => {
  const itemRoot = request.path.join({
    segments: [request.ruleSetRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
  });
  const root = absolutePathSchema.safeParse(itemRoot);
  if (!root.success) {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: itemRoot, detail: "is not an absolute path" },
    };
  }
  const within = [TERM_LANGUAGE, TERM_FOLDER];
  const folder = request.path.join({ segments: [root.data, ...within] });
  if (request.fileText.exists({ path: folder }) === "absent") {
    return { outcome: "ok", value: [] };
  }
  const items = readFolderItems({
    ...request,
    root: root.data,
    within,
    holder: "vocabulary",
    mapRecipeToSplit,
  });
  return items.outcome === "failed"
    ? items
    : { outcome: "ok", value: items.value.flatMap(mapPlacedItemToTerms) };
};
