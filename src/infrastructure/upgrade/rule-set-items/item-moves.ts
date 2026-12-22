import { z } from "zod";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import {
  type ItemFileRefusal,
  type ItemFiles,
  mapPathsToItemFiles,
} from "../../content-files/item-folders/item-identity.ts";
import { filesUnder } from "../../content-files/item-folders/item-listing.ts";
import {
  type ItemTexts,
  mapFactsPageToItemTexts,
  mapTextToItemPage,
} from "../../content-files/item-folders/item-text.ts";
import { createItemFiles, type ItemFile, mapRecipeToFiles } from "./recipe-files.ts";

export type MovedFile = {
  readonly path: AbsolutePath;
  readonly folder: AbsolutePath;
  readonly text: string;
};

const placeSchema = z.strictObject({ path: absolutePathSchema, folder: absolutePathSchema });

type ItemsSource = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join" | "directoryOf">;
  readonly ruleSetRoot: AbsolutePath;
};

type Moves = Result<readonly MovedFile[], VersionTwoLoadFailure>;

type PlacedFiles = ItemsSource & {
  readonly itemRoot: AbsolutePath;
  readonly files: ItemFiles;
};

type FoundTexts = {
  readonly form: "this-version" | "facts-in-page";
  readonly texts: ItemTexts;
};

const readText = (
  request: PlacedFiles & { readonly file: string },
): Result<string, VersionTwoLoadFailure> => {
  const path = request.path.join({ segments: [request.itemRoot, request.file] });
  const text = request.fileText.read({ path });
  return text.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unreadable", path, detail: text.error.detail } }
    : text;
};

const createMalformed = (
  request: ItemsSource & {
    readonly itemRoot: AbsolutePath;
    readonly refused: ItemFileRefusal;
  },
): Result<never, VersionTwoLoadFailure> => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: request.path.join({ segments: [request.itemRoot, request.refused.path] }),
    detail: request.refused.refusal,
  },
});

const readFactsPage = (
  request: PlacedFiles,
): Result<FoundTexts | undefined, VersionTwoLoadFailure> => {
  const { files } = request;
  const page = readText({ ...request, file: files.page });
  if (page.outcome === "failed") {
    return page;
  }
  const read = mapTextToItemPage({ text: page.value });
  if (read.outcome === "ok" || read.error.kind === "malformed") {
    return { outcome: "ok", value: undefined };
  }
  const texts = mapFactsPageToItemTexts({ text: page.value });
  return texts.outcome === "failed"
    ? createMalformed({ ...request, refused: { path: files.page, refusal: texts.error } })
    : { outcome: "ok", value: { form: "facts-in-page", texts: texts.value } };
};

const readTexts = (request: PlacedFiles): Result<FoundTexts | undefined, VersionTwoLoadFailure> => {
  const { files } = request;
  if (files.factsFile === "absent") {
    return readFactsPage(request);
  }
  const page = readText({ ...request, file: files.page });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readText({ ...request, file: files.facts });
  return facts.outcome === "failed"
    ? facts
    : {
        outcome: "ok",
        value: { form: "this-version", texts: { page: page.value, facts: facts.value } },
      };
};

const mapFileToMove = (
  request: PlacedFiles & { readonly file: ItemFile },
): Result<MovedFile, VersionTwoLoadFailure> => {
  const joined = request.path.join({ segments: [request.itemRoot, request.file.path] });
  const placed = placeSchema.safeParse({
    path: joined,
    folder: request.path.directoryOf({ path: joined }),
  });
  return placed.success
    ? { outcome: "ok", value: { ...placed.data, text: request.file.text } }
    : {
        outcome: "failed",
        error: { kind: "file-unwritable", path: joined, detail: "is not an absolute path" },
      };
};

const readMovesOfItem = (request: PlacedFiles & { readonly pages: readonly string[] }): Moves => {
  const { files, pages } = request;
  const found = readTexts(request);
  if (found.outcome === "failed") {
    return found;
  }
  if (found.value === undefined) {
    return { outcome: "ok", value: [] };
  }
  const { form, texts } = found.value;
  const recipe: Result<readonly ItemFile[], ItemFileRefusal> =
    files.identity.kind === "recipe"
      ? mapRecipeToFiles({ files, texts, pages })
      : { outcome: "ok", value: [] };
  if (recipe.outcome === "failed") {
    return createMalformed({ ...request, refused: recipe.error });
  }
  const unsplit = form === "facts-in-page" ? createItemFiles({ page: files.page, texts }) : [];
  return everyOk({
    entries: recipe.value.length > 0 ? recipe.value : unsplit,
    resolve: (file) => mapFileToMove({ ...request, file }),
  });
};

export const readItemMoves = (request: ItemsSource): Moves => {
  const joined = request.path.join({
    segments: [request.ruleSetRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
  });
  const itemRoot = absolutePathSchema.safeParse(joined);
  if (!itemRoot.success) {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: joined, detail: "is not an absolute path" },
    };
  }
  if (request.fileText.exists({ path: itemRoot.data }) === "absent") {
    return { outcome: "ok", value: [] };
  }
  const listed = filesUnder({ ...request, root: itemRoot.data });
  if (listed.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: listed.error.path, detail: listed.error.detail },
    };
  }
  const paired = mapPathsToItemFiles({ paths: listed.value });
  if (paired.outcome === "failed") {
    return createMalformed({ ...request, itemRoot: itemRoot.data, refused: paired.error });
  }
  const pages = paired.value.map(({ page }) => page);
  const moves = everyOk({
    entries: paired.value.filter(
      ({ factsFile, identity }) => factsFile === "absent" || identity.kind === "recipe",
    ),
    resolve: (files) => readMovesOfItem({ ...request, itemRoot: itemRoot.data, files, pages }),
  });
  return moves.outcome === "failed" ? moves : { outcome: "ok", value: moves.value.flat() };
};
