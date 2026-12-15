import type { RepoPath } from "../repository/repo-path-types.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "./test-files.ts";

export type GeneratedFiles = { readonly files: readonly string[]; readonly outsideParty: string };

export type LayerRole = "domain" | "application" | "adapters" | "root";

export const LAYER_ROLES = [
  "domain",
  "application",
  "adapters",
  "root",
] as const satisfies readonly LayerRole[];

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
};

export type ConventionKey = "generated" | "layers" | "testFiles" | "fixtures";

export const CONVENTION_KEYS = [
  "generated",
  "layers",
  "testFiles",
  "fixtures",
] as const satisfies readonly ConventionKey[];

export const CONVENTIONS_READ_ONLY_WHEN_DECLARED: readonly ConventionKey[] = ["layers"];

export type ConventionsReading = {
  readonly conventions: Conventions;
  readonly declared: readonly ConventionKey[];
};

export const DEFAULT_CONVENTIONS: Conventions = {
  generated: [],
  layers: [],
  testFiles: DEFAULT_TEST_FILES,
  fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
};
