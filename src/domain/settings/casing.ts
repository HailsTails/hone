import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepositoryFolder } from "../repository/repository-folder.ts";

type FileCasings = readonly ["kebab-case", "PascalCase", "camelCase", "snake_case"];

export type FileCasing = FileCasings[number];

export const FILE_CASINGS: FileCasings = ["kebab-case", "PascalCase", "camelCase", "snake_case"];

export const DEFAULT_FILE_CASINGS: readonly FileCasing[] = ["kebab-case", "PascalCase"];

type IdentifierCasings = readonly ["camelCase", "PascalCase", "snake_case", "CONSTANT_CASE"];

export type IdentifierCasing = IdentifierCasings[number];

export const IDENTIFIER_CASINGS: IdentifierCasings = [
  "camelCase",
  "PascalCase",
  "snake_case",
  "CONSTANT_CASE",
];

type IdentifierKinds = readonly [
  "constant",
  "variable",
  "function",
  "globalFunction",
  "parameter",
  "type",
  "enumMember",
  "classMember",
  "staticMember",
  "objectProperty",
  "objectMethod",
  "typeProperty",
  "typeMethod",
  "defaultImport",
  "namespaceImport",
];

export type IdentifierKind = IdentifierKinds[number];

export const IDENTIFIER_KINDS: IdentifierKinds = [
  "constant",
  "variable",
  "function",
  "globalFunction",
  "parameter",
  "type",
  "enumMember",
  "classMember",
  "staticMember",
  "objectProperty",
  "objectMethod",
  "typeProperty",
  "typeMethod",
  "defaultImport",
  "namespaceImport",
];

export type IdentifierCasingChoices = Readonly<
  Partial<Record<IdentifierKind, readonly IdentifierCasing[]>>
>;

export type FolderCasing = {
  readonly folders: readonly RepositoryFolder[];
  readonly files?: readonly FileCasing[];
  readonly identifiers?: IdentifierCasingChoices;
};

export type CasingReach = "files" | "identifiers";

const casingReachByCheck: Readonly<Partial<Record<CheckAddressText, CasingReach>>> = {
  "name-off-its-casing#filename-case": "files",
  "name-off-its-casing#naming-convention": "identifiers",
};

export const mapCheckToCasingReach = (address: CheckAddressText): CasingReach | undefined =>
  casingReachByCheck[address];

export const mapFolderCasingToReaches = (casing: FolderCasing): readonly CasingReach[] => [
  ...(casing.files === undefined ? [] : (["files"] as const)),
  ...(Object.keys(casing.identifiers ?? {}).length === 0 ? [] : (["identifiers"] as const)),
];

export type CasingChoice = "chosen" | "unchosen";

export const mapFolderCasingToChoice = (casing: FolderCasing): CasingChoice =>
  mapFolderCasingToReaches(casing).length === 0 ? "unchosen" : "chosen";
