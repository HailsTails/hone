import { z } from "zod";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { FactsBlockFault } from "../../../domain/language-layer/item-fault.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import {
  type ItemFileRefusal,
  type ItemFiles,
  mapPathToFileRole,
  mapPathsToItemFiles,
} from "../../content-files/item-folders/item-identity.ts";
import { filesUnder } from "../../content-files/item-folders/item-listing.ts";
import {
  type ItemTexts,
  mapFactsPageToItemTexts,
  mapTextToItemPage,
} from "../../content-files/item-folders/item-text.ts";
import type { ItemFile } from "./example-standing.ts";
import {
  type BrokenText,
  type LineBreak,
  mapBrokenToFileText,
  mapFileTextToBroken,
} from "./line-breaks.ts";
import { createItemFiles, createRecipeFolder, mapRecipeToFiles } from "./recipe-files.ts";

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

type FactsBlockTexts = Result<ItemTexts, FactsBlockFault>;

type PageFacts = FactsBlockTexts | undefined;

type ItemMoveRequest = PlacedFiles & { readonly held: readonly ItemFile[] };

type LineBreaks = { readonly page: LineBreak; readonly facts: LineBreak };

const readText = (
  request: PlacedFiles & { readonly file: string },
): Result<BrokenText, VersionTwoLoadFailure> => {
  const path = request.path.join({ segments: [request.itemRoot, request.file] });
  const read = request.fileText.read({ path });
  return read.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unreadable", path, detail: read.error.detail } }
    : { outcome: "ok", value: mapFileTextToBroken({ fileText: read.value }) };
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
    detail: request.refused.detail,
  },
});

const readHeldFiles = (
  request: PlacedFiles & { readonly paths: readonly string[] },
): Result<readonly ItemFile[], VersionTwoLoadFailure> =>
  everyOk({
    entries:
      request.files.identity.kind === "recipe"
        ? request.paths.filter((path) =>
            path.startsWith(createRecipeFolder({ recipePage: request.files.page })),
          )
        : [],
    resolve: (path) => {
      const read = readText({ ...request, file: path });
      return read.outcome === "failed"
        ? read
        : { outcome: "ok", value: { path, text: read.value.text } };
    },
  });

const mapFileToMove = (
  request: PlacedFiles & { readonly file: ItemFile; readonly lineBreaks: LineBreaks },
): Result<MovedFile, VersionTwoLoadFailure> => {
  const { file, lineBreaks } = request;
  const joined = request.path.join({ segments: [request.itemRoot, file.path] });
  const role = mapPathToFileRole({ path: file.path });
  const lineBreak = role === "page" ? lineBreaks.page : lineBreaks.facts;
  const placed = placeSchema.safeParse({
    path: joined,
    folder: request.path.directoryOf({ path: joined }),
  });
  return placed.success
    ? {
        outcome: "ok",
        value: { ...placed.data, text: mapBrokenToFileText({ text: file.text, lineBreak }) },
      }
    : {
        outcome: "failed",
        error: { kind: "file-unwritable", path: joined, detail: "is not an absolute path" },
      };
};

const mapFilesToMoves = (
  request: PlacedFiles & {
    readonly itemFiles: Result<readonly ItemFile[], ItemFileRefusal>;
    readonly lineBreaks: LineBreaks;
  },
): Moves =>
  request.itemFiles.outcome === "failed"
    ? createMalformed({ ...request, refused: request.itemFiles.error })
    : everyOk({
        entries: request.itemFiles.value,
        resolve: (file) => mapFileToMove({ ...request, file }),
      });

const mapFactsPageToFiles = (
  request: ItemMoveRequest & { readonly texts: FactsBlockTexts },
): Result<readonly ItemFile[], ItemFileRefusal> => {
  const { files, held, texts } = request;
  if (texts.outcome === "failed") {
    return {
      outcome: "failed",
      error: { path: files.page, detail: { kind: "item", fault: texts.error } },
    };
  }
  const moved = { files, held, texts: texts.value, factsPlace: "in-the-page" } as const;
  const recipe = files.identity.kind === "recipe" ? mapRecipeToFiles(moved) : undefined;
  return recipe === undefined || (recipe.outcome === "ok" && recipe.value.length === 0)
    ? { outcome: "ok", value: createItemFiles({ ...moved, page: files.page }) }
    : recipe;
};

const readMovesBesideFacts = (
  request: ItemMoveRequest & { readonly page: BrokenText; readonly pageFacts: PageFacts },
): Moves => {
  const { files, page, pageFacts } = request;
  if (pageFacts === undefined && files.identity.kind !== "recipe") {
    return { outcome: "ok", value: [] };
  }
  const facts = readText({ ...request, file: files.facts });
  if (facts.outcome === "failed") {
    return facts;
  }
  const lineBreaks = { page: page.lineBreak, facts: facts.value.lineBreak };
  const unfinished =
    pageFacts === undefined ? undefined : mapFactsPageToFiles({ ...request, texts: pageFacts });
  if (
    unfinished?.outcome === "ok" &&
    unfinished.value.some(({ path, text }) => path === files.facts && text === facts.value.text)
  ) {
    return mapFilesToMoves({ ...request, itemFiles: unfinished, lineBreaks });
  }
  return files.identity.kind === "recipe"
    ? mapFilesToMoves({
        ...request,
        lineBreaks,
        itemFiles: mapRecipeToFiles({
          ...request,
          texts: { page: page.text, facts: facts.value.text },
          factsPlace: "beside-the-page",
        }),
      })
    : { outcome: "ok", value: [] };
};

const readMovesOfItem = (request: PlacedFiles & { readonly paths: readonly string[] }): Moves => {
  const { files } = request;
  const page = readText({ ...request, file: files.page });
  if (page.outcome === "failed") {
    return page;
  }
  const { lineBreak, text } = page.value;
  const read = mapTextToItemPage({ text });
  const pageFacts =
    read.outcome === "failed" && read.error.kind === "facts-in-page"
      ? mapFactsPageToItemTexts({ text })
      : undefined;
  const held = readHeldFiles(request);
  if (held.outcome === "failed") {
    return held;
  }
  const itemRequest = { ...request, held: held.value };
  if (files.factsFile === "present") {
    return readMovesBesideFacts({ ...itemRequest, page: page.value, pageFacts });
  }
  return pageFacts === undefined
    ? { outcome: "ok", value: [] }
    : mapFilesToMoves({
        ...itemRequest,
        itemFiles: mapFactsPageToFiles({ ...itemRequest, texts: pageFacts }),
        lineBreaks: { page: lineBreak, facts: lineBreak },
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
  const moves = everyOk({
    entries: paired.value,
    resolve: (files) =>
      readMovesOfItem({ ...request, itemRoot: itemRoot.data, files, paths: listed.value }),
  });
  return moves.outcome === "failed" ? moves : { outcome: "ok", value: moves.value.flat() };
};
