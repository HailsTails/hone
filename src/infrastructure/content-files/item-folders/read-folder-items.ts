import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { type FoundItem, mapTextsToFoundItems, type MapRecipeToSplit } from "./found-item.ts";
import type { PlacedItem } from "./item-document.ts";
import {
  type ItemFiles,
  type ItemHolder,
  mapPathToHolder,
  mapPathsToItemFiles,
} from "./item-identity.ts";
import { listItemFiles } from "./item-listing.ts";
import { createPlacedItem, type FactsText, type PlacedItemRefusal } from "./placed-item.ts";

type ItemFolderFiles = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly root: AbsolutePath;
  readonly mapRecipeToSplit: MapRecipeToSplit;
};

type ItemsRead = Result<readonly PlacedItem[], VersionTwoLoadFailure>;

const malformed = (request: {
  readonly path: string;
  readonly detail: string;
}): VersionTwoLoadFailure => ({
  kind: "file-malformed",
  path: request.path,
  detail: request.detail,
});

const readText = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<string, VersionTwoLoadFailure> => {
  const text = request.fileText.read({ path: request.path });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: request.path, detail: text.error.detail },
      }
    : text;
};

const readFacts = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
  readonly files: ItemFiles;
}): Result<FactsText, VersionTwoLoadFailure> => {
  if (request.files.factsFile === "absent") {
    return { outcome: "ok", value: { file: "absent" } };
  }
  const text = readText(request);
  return text.outcome === "failed"
    ? text
    : { outcome: "ok", value: { file: "present", text: text.value } };
};

type JoinItemPath = (file: string) => string;

const mapRefusalToFailure = (request: {
  readonly refusal: PlacedItemRefusal;
  readonly join: JoinItemPath;
}): VersionTwoLoadFailure => {
  const { join, refusal } = request;
  return refusal.kind === "facts-in-page"
    ? { kind: "item-facts-in-page", path: join(refusal.path) }
    : malformed({ path: join(refusal.path), detail: refusal.refusal });
};

const mapFoundItemToPlacedItem = (request: {
  readonly found: FoundItem;
  readonly join: JoinItemPath;
}): Result<PlacedItem, VersionTwoLoadFailure> => {
  const { found, join } = request;
  const prosedItem = createPlacedItem(found);
  return prosedItem.outcome === "failed"
    ? { outcome: "failed", error: mapRefusalToFailure({ refusal: prosedItem.error, join }) }
    : { outcome: "ok", value: { ...prosedItem.value.placed, sourceFile: join(found.source) } };
};

const readFileItems = (request: ItemFolderFiles & { readonly files: ItemFiles }): ItemsRead => {
  const { fileText, files } = request;
  const join = (file: string): string => request.path.join({ segments: [request.root, file] });
  const page = readText({ fileText, path: join(files.page) });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readFacts({ fileText, path: join(files.facts), files });
  if (facts.outcome === "failed") {
    return facts;
  }
  const found = mapTextsToFoundItems({
    files,
    page: page.value,
    facts: facts.value,
    mapRecipeToSplit: request.mapRecipeToSplit,
  });
  return found.outcome === "failed"
    ? {
        outcome: "failed",
        error: malformed({ path: join(found.error.path), detail: found.error.refusal }),
      }
    : everyOk({
        entries: found.value,
        resolve: (each) => mapFoundItemToPlacedItem({ found: each, join }),
      });
};

const readPlacedItems = (
  request: ItemFolderFiles & { readonly files: readonly string[] },
): ItemsRead => {
  const paired = mapPathsToItemFiles({ paths: request.files });
  if (paired.outcome === "failed") {
    return {
      outcome: "failed",
      error: malformed({
        path: request.path.join({ segments: [request.root, paired.error.path] }),
        detail: paired.error.refusal,
      }),
    };
  }
  const reads = everyOk({
    entries: paired.value,
    resolve: (files) => readFileItems({ ...request, files }),
  });
  return reads.outcome === "failed" ? reads : { outcome: "ok", value: reads.value.flat() };
};

export const readFolderItems = (
  request: ItemFolderFiles & { readonly within: readonly string[]; readonly holder: ItemHolder },
): Result<readonly PlacedItem[], VersionTwoLoadFailure> => {
  const files = listItemFiles({ ...request, holders: [request.holder] });
  return files.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: files.error.path, detail: files.error.detail },
      }
    : readPlacedItems({
        ...request,
        files: files.value.filter((path) => mapPathToHolder({ path }) === request.holder),
      });
};
