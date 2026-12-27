import type { RepoPath } from "../repository/repo-path-types.ts";
import type { FolderCasing } from "./casing.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "./test-files.ts";

export type GeneratedFiles = { readonly files: readonly string[]; readonly outsideParty: string };

type LayerRoles = readonly ["domain", "application", "adapters", "root"];

export type LayerRole = LayerRoles[number];

export const LAYER_ROLES: LayerRoles = ["domain", "application", "adapters", "root"];

export type Layer = {
  readonly name: string;
  readonly role: LayerRole;
  readonly folders: readonly RepoPath[];
  readonly reaches: readonly string[];
};

export type DeclaredLayer = {
  readonly name: string;
  readonly role: LayerRole;
  readonly folders: readonly string[];
  readonly reaches?: readonly string[];
};

export type Conventions = {
  readonly generated: readonly GeneratedFiles[];
  readonly layers: readonly Layer[];
  readonly testFiles: TestFiles;
  readonly fixtures: readonly string[];
  readonly casing: readonly FolderCasing[];
};

type ConventionKeys = readonly [
  Extract<keyof Conventions, "generated">,
  Extract<keyof Conventions, "layers">,
  Extract<keyof Conventions, "testFiles">,
  Extract<keyof Conventions, "fixtures">,
  Extract<keyof Conventions, "casing">,
];

export type ConventionKey = ConventionKeys[number];

export const CONVENTION_KEYS: ConventionKeys = [
  "generated",
  "layers",
  "testFiles",
  "fixtures",
  "casing",
];

type ConventionsRefusedWhenEmpty = readonly [
  Extract<ConventionKey, "layers">,
  Extract<ConventionKey, "fixtures">,
];

export const CONVENTIONS_REFUSED_WHEN_EMPTY: ConventionsRefusedWhenEmpty = ["layers", "fixtures"];

export type ConventionsReading = {
  readonly conventions: Conventions;
  readonly declared: readonly ConventionKey[];
};

export const USUAL_FIXTURE_FOLDERS: readonly string[] = [
  "fixtures",
  "__fixtures__",
  "test-fixtures",
];

export const DEFAULT_CONVENTIONS: Conventions = {
  generated: [],
  layers: [],
  testFiles: DEFAULT_TEST_FILES,
  fixtures: [],
  casing: [],
};
