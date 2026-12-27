import { isCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { ItemDetail } from "../../../domain/report/malformed-detail.ts";
import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { Result } from "../../../domain/result.ts";
import { recordKindNameSchema } from "../symptom-catalogues/symptom-catalogue-wire.ts";

type OwnFolderKind = "principle" | "rule" | "case" | "recipe" | "record-kind" | "symptom";

type HeldWithinKind = "example" | "check";

export type ItemKind = OwnFolderKind | HeldWithinKind;

export type ItemPlace =
  | { readonly kind: OwnFolderKind }
  | { readonly kind: HeldWithinKind; readonly within: string };

export type ItemIdentity = ItemPlace & { readonly name: string };

export type FileRole = "page" | "facts" | "other";

export type ItemFiles = {
  readonly identity: ItemIdentity;
  readonly page: string;
  readonly facts: string;
  readonly factsFile: "present" | "absent";
};

export type ItemFileRefusal = {
  readonly path: string;
  readonly detail: ParserText<"json"> | ItemDetail;
};

type Placement = Result<ItemIdentity, ItemFault>;

export const PAGE_EXTENSION = ".md";

export const FACTS_EXTENSION = ".json";

const ROLE_EXTENSIONS: ReadonlyMap<Exclude<FileRole, "other">, string> = new Map<
  Exclude<FileRole, "other">,
  string
>([
  ["page", PAGE_EXTENSION],
  ["facts", FACTS_EXTENSION],
]);

const LIST_PAGE_FILE = "README.md";

const SEGMENT_SEPARATOR = "/";

const ROOT_KIND_FOLDERS: ReadonlyMap<string, OwnFolderKind> = new Map<string, OwnFolderKind>([
  ["principles", "principle"],
  ["rules", "rule"],
  ["cases", "case"],
  ["record-kinds", "record-kind"],
]);

const LANGUAGE_KIND_FOLDERS: ReadonlyMap<string, OwnFolderKind> = new Map<string, OwnFolderKind>([
  ["symptoms", "symptom"],
  ["recipes", "recipe"],
]);

type HeldWithin = {
  readonly kind: HeldWithinKind;
  readonly folderFault: "symptom-folder-malformed" | "recipe-folder-malformed";
};

const LANGUAGE_FOLDERS_HOLDING_WITHIN: ReadonlyMap<string, HeldWithin> = new Map<
  string,
  HeldWithin
>([
  ["symptoms", { kind: "check", folderFault: "symptom-folder-malformed" }],
  ["recipes", { kind: "example", folderFault: "recipe-folder-malformed" }],
]);

const mapNameToFault = (request: {
  readonly kind: ItemKind;
  readonly name: string;
}): ItemFault | undefined => {
  switch (request.kind) {
    case "record-kind":
      return recordKindNameSchema.safeParse(request.name).success
        ? undefined
        : { kind: "record-kind-unknown", name: request.name };
    case "principle":
    case "rule":
    case "case":
    case "recipe":
    case "example":
    case "symptom":
    case "check":
      return isCatalogueName(request.name)
        ? undefined
        : { kind: "item-name-malformed", name: request.name };
  }
};

const createIdentity = (identity: ItemIdentity): Placement => {
  const fault = mapNameToFault(identity);
  return fault === undefined
    ? { outcome: "ok", value: identity }
    : { outcome: "failed", error: fault };
};

const mapFolderToPlacement = (request: {
  readonly held: HeldWithin;
  readonly stem: string;
  readonly folder: string;
}): Placement => {
  const { folder, held, stem } = request;
  return isCatalogueName(folder)
    ? createIdentity({ kind: held.kind, name: stem, within: folder })
    : { outcome: "failed", error: { kind: held.folderFault, folder } };
};

const mapFoldersToIdentity = (request: {
  readonly folders: readonly string[];
  readonly stem: string;
}): Placement => {
  const [first, second, third] = request.folders;
  const rootKind = first === undefined ? undefined : ROOT_KIND_FOLDERS.get(first);
  const languageKind = second === undefined ? undefined : LANGUAGE_KIND_FOLDERS.get(second);
  if (request.folders.length === 1 && rootKind !== undefined) {
    return createIdentity({ kind: rootKind, name: request.stem });
  }
  if (request.folders.length === 2 && languageKind !== undefined) {
    return createIdentity({ kind: languageKind, name: request.stem });
  }
  const held = second === undefined ? undefined : LANGUAGE_FOLDERS_HOLDING_WITHIN.get(second);
  if (request.folders.length === 3 && held !== undefined && third !== undefined) {
    return mapFolderToPlacement({ held, stem: request.stem, folder: third });
  }
  return { outcome: "failed", error: { kind: "outside-item-folders" } };
};

const segmentsOf = (request: { readonly path: string }): readonly string[] =>
  request.path.split(SEGMENT_SEPARATOR);

const fileOf = (request: { readonly path: string }): string => segmentsOf(request).at(-1) ?? "";

type FolderPlace = "under-a-kind-folder" | "elsewhere";

const folderPlaceOf = (request: { readonly folders: readonly string[] }): FolderPlace => {
  const [first, second] = request.folders;
  const underRootKind = first !== undefined && ROOT_KIND_FOLDERS.has(first);
  const underLanguageKind = second !== undefined && LANGUAGE_KIND_FOLDERS.has(second);
  return underRootKind || underLanguageKind ? "under-a-kind-folder" : "elsewhere";
};

const mapFileToRole = (request: { readonly file: string }): FileRole =>
  request.file === LIST_PAGE_FILE
    ? "other"
    : ([...ROLE_EXTENSIONS].find(([, extension]) => request.file.endsWith(extension))?.[0] ??
      "other");

export const mapPathToFileRole = (request: { readonly path: string }): FileRole =>
  folderPlaceOf({ folders: segmentsOf(request).slice(0, -1) }) === "under-a-kind-folder"
    ? mapFileToRole({ file: fileOf(request) })
    : "other";

const mapFileToStem = (request: { readonly file: string }): string => {
  const extension = [...ROLE_EXTENSIONS.values()].find((each) => request.file.endsWith(each));
  return extension === undefined ? request.file : request.file.slice(0, -extension.length);
};

export const mapPathToIdentity = (request: { readonly path: string }): Placement =>
  mapFoldersToIdentity({
    folders: segmentsOf(request).slice(0, -1),
    stem: mapFileToStem({ file: fileOf(request) }),
  });

export const createFactsPath = (request: { readonly page: string }): string =>
  `${request.page.slice(0, -PAGE_EXTENSION.length)}${FACTS_EXTENSION}`;

const createPagePath = (request: { readonly facts: string }): string =>
  `${request.facts.slice(0, -FACTS_EXTENSION.length)}${PAGE_EXTENSION}`;

const mapPageToItemFiles = (request: {
  readonly page: string;
  readonly held: ReadonlySet<string>;
}): Result<ItemFiles, ItemFileRefusal> => {
  const identity = mapPathToIdentity({ path: request.page });
  if (identity.outcome === "failed") {
    return {
      outcome: "failed",
      error: { path: request.page, detail: { kind: "item", fault: identity.error } },
    };
  }
  const facts = createFactsPath({ page: request.page });
  return {
    outcome: "ok",
    value: {
      identity: identity.value,
      page: request.page,
      facts,
      factsFile: request.held.has(facts) ? "present" : "absent",
    },
  };
};

export const mapPathsToItemFiles = (request: {
  readonly paths: readonly string[];
}): Result<readonly ItemFiles[], ItemFileRefusal> => {
  const held = new Set(request.paths);
  const orphan = request.paths
    .filter((path) => mapPathToFileRole({ path }) === "facts")
    .find((facts) => !held.has(createPagePath({ facts })));
  if (orphan !== undefined) {
    return {
      outcome: "failed",
      error: {
        path: orphan,
        detail: {
          kind: "item",
          fault: {
            kind: "page-missing",
            page: fileOf({ path: createPagePath({ facts: orphan }) }),
          },
        },
      },
    };
  }
  const paired = request.paths
    .filter((path) => mapPathToFileRole({ path }) === "page")
    .map((page) => mapPageToItemFiles({ page, held }));
  const failure = paired.find((each) => each.outcome === "failed");
  return failure?.outcome === "failed"
    ? failure
    : {
        outcome: "ok",
        value: paired.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])),
      };
};

export const createFactsFileName = (request: { readonly files: ItemFiles }): string =>
  fileOf({ path: request.files.facts });
