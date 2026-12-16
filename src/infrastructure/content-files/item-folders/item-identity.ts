import { isCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { Result } from "../../../domain/result.ts";
import { recordKindNameSchema } from "../symptom-catalogues/symptom-catalogue-wire.ts";

export type ItemKind =
  | "principle"
  | "rule"
  | "case"
  | "recipe"
  | "example"
  | "record-kind"
  | "symptom"
  | "check"
  | "term";

export type ItemIdentity = {
  readonly kind: ItemKind;
  readonly name: string;
  readonly within: string | undefined;
};

export type FileRole = "page" | "facts" | "other";

export type ItemHolder = "catalogue" | "vocabulary";

export type ItemFiles = {
  readonly identity: ItemIdentity;
  readonly page: string;
  readonly facts: string;
  readonly factsFile: "present" | "absent";
};

export type ItemFileRefusal = { readonly path: string; readonly refusal: string };

type Placement = Result<ItemIdentity, { readonly refusal: string }>;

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

const ROOT_KIND_FOLDERS: ReadonlyMap<string, ItemKind> = new Map<string, ItemKind>([
  ["principles", "principle"],
  ["rules", "rule"],
  ["cases", "case"],
  ["record-kinds", "record-kind"],
]);

export const TERM_FOLDER = "vocabulary";

const LANGUAGE_KIND_FOLDERS: ReadonlyMap<string, ItemKind> = new Map<string, ItemKind>([
  ["symptoms", "symptom"],
  ["recipes", "recipe"],
  [TERM_FOLDER, "term"],
]);

type HeldWithin = { readonly kind: "check" | "example"; readonly place: string };

const LANGUAGE_FOLDERS_HOLDING_WITHIN: ReadonlyMap<string, HeldWithin> = new Map<
  string,
  HeldWithin
>([
  ["symptoms", { kind: "check", place: "a check sits in the folder of its symptom" }],
  ["recipes", { kind: "example", place: "an example sits in the folder of its recipe" }],
]);

const NOT_A_NAME = "is not a lower-case hyphenated name";

const placed = (identity: ItemIdentity): Placement => ({ outcome: "ok", value: identity });

const refused = (refusal: string): Placement => ({ outcome: "failed", error: { refusal } });

const createNameRefusal = (request: {
  readonly kind: ItemKind;
  readonly name: string;
}): string | undefined => {
  switch (request.kind) {
    case "record-kind":
      return recordKindNameSchema.safeParse(request.name).success
        ? undefined
        : `${request.name} is not the name of a record kind`;
    case "principle":
    case "rule":
    case "case":
    case "recipe":
    case "example":
    case "symptom":
    case "check":
    case "term":
      return isCatalogueName(request.name) ? undefined : `${request.name} ${NOT_A_NAME}`;
  }
};

const named = (request: ItemIdentity): Placement => {
  const refusal = createNameRefusal(request);
  return refusal === undefined ? placed(request) : refused(refusal);
};

const mapFolderToPlacement = (request: {
  readonly held: HeldWithin;
  readonly stem: string;
  readonly folder: string;
}): Placement => {
  const { folder, held, stem } = request;
  return isCatalogueName(folder)
    ? named({ kind: held.kind, name: stem, within: folder })
    : refused(`${folder} ${NOT_A_NAME}, and ${held.place}`);
};

const placementOfFolders = (request: {
  readonly folders: readonly string[];
  readonly stem: string;
}): Placement => {
  const [first, second, third] = request.folders;
  const rootKind = first === undefined ? undefined : ROOT_KIND_FOLDERS.get(first);
  const languageKind = second === undefined ? undefined : LANGUAGE_KIND_FOLDERS.get(second);
  if (request.folders.length === 1 && rootKind !== undefined) {
    return named({ kind: rootKind, name: request.stem, within: undefined });
  }
  if (request.folders.length === 2 && languageKind !== undefined) {
    return named({ kind: languageKind, name: request.stem, within: undefined });
  }
  const held = second === undefined ? undefined : LANGUAGE_FOLDERS_HOLDING_WITHIN.get(second);
  if (request.folders.length === 3 && held !== undefined && third !== undefined) {
    return mapFolderToPlacement({ held, stem: request.stem, folder: third });
  }
  return refused("sits where no kind of item is kept");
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

export const mapPathToHolder = (request: { readonly path: string }): ItemHolder =>
  segmentsOf(request)[1] === TERM_FOLDER ? "vocabulary" : "catalogue";

export const mapFolderToHolder = (request: { readonly path: string }): ItemHolder | "undecided" =>
  segmentsOf(request).length < 2 ? "undecided" : mapPathToHolder(request);

export const mapPathToFileRole = (request: { readonly path: string }): FileRole =>
  folderPlaceOf({ folders: segmentsOf(request).slice(0, -1) }) === "under-a-kind-folder"
    ? mapFileToRole({ file: fileOf(request) })
    : "other";

const mapFileToStem = (request: { readonly file: string }): string => {
  const extension = [...ROLE_EXTENSIONS.values()].find((each) => request.file.endsWith(each));
  return extension === undefined ? request.file : request.file.slice(0, -extension.length);
};

export const mapPathToIdentity = (request: { readonly path: string }): Placement =>
  placementOfFolders({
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
    return { outcome: "failed", error: { path: request.page, refusal: identity.error.refusal } };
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
        refusal: `has no ${fileOf({ path: createPagePath({ facts: orphan }) })} beside it to hold its title and prose`,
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

export const createAbsentFactsRefusal = (request: { readonly files: ItemFiles }): string =>
  `has no ${createFactsFileName(request)} beside it to hold its facts`;
