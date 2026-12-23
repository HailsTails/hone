import type { RepoPath } from "../repository/repo-path-types.ts";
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

export type DeclaredContext = {
  readonly name: string;
  readonly folders: readonly string[];
  readonly reaches: readonly string[];
};

export type Context = {
  readonly name: string;
  readonly folders: readonly RepoPath[];
  readonly reaches: readonly string[];
};

export type Conventions = {
  readonly generated: readonly GeneratedFiles[];
  readonly layers: readonly Layer[];
  readonly contexts: readonly Context[];
  readonly testFiles: TestFiles;
  readonly fixtures: readonly string[];
};

type ConventionKeys = readonly [
  Extract<keyof Conventions, "generated">,
  Extract<keyof Conventions, "layers">,
  Extract<keyof Conventions, "contexts">,
  Extract<keyof Conventions, "testFiles">,
  Extract<keyof Conventions, "fixtures">,
];

export type ConventionKey = ConventionKeys[number];

export const CONVENTION_KEYS: ConventionKeys = [
  "generated",
  "layers",
  "contexts",
  "testFiles",
  "fixtures",
];

export const CONVENTIONS_READ_ONLY_WHEN_DECLARED: readonly ConventionKey[] = ["layers", "contexts"];

export type ConventionsReading = {
  readonly conventions: Conventions;
  readonly declared: readonly ConventionKey[];
};

export const DEFAULT_CONVENTIONS: Conventions = {
  generated: [],
  layers: [],
  contexts: [],
  testFiles: DEFAULT_TEST_FILES,
  fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
};
