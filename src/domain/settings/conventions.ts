import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapEditionToReach } from "../rule-set/edition-reach.ts";
import type { Edition } from "../rule-set/edition-types.ts";
import type { FolderCasing } from "./casing.ts";
import type { FolderFixtures } from "./folder-fixtures.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "./test-files.ts";
import type { VendoredFolder } from "./vendored.ts";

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
  readonly fixtures: readonly FolderFixtures[];
  readonly casing: readonly FolderCasing[];
  readonly vendored: readonly VendoredFolder[];
};

type ConventionKeys = readonly [
  Extract<keyof Conventions, "generated">,
  Extract<keyof Conventions, "layers">,
  Extract<keyof Conventions, "testFiles">,
  Extract<keyof Conventions, "fixtures">,
  Extract<keyof Conventions, "casing">,
  Extract<keyof Conventions, "vendored">,
];

export type ConventionKey = ConventionKeys[number];

export type ConventionReading<From extends string = Edition> =
  | ConventionKey
  | { readonly key: ConventionKey; readonly from: From };

export const mapEditionToConventions = (request: {
  readonly edition: Edition;
  readonly conventions: readonly ConventionReading[];
}): readonly ConventionKey[] =>
  request.conventions.flatMap((reading) => {
    if (typeof reading === "string") return [reading];
    return mapEditionToReach({ edition: request.edition, introducedIn: reading.from }) === "reached"
      ? [reading.key]
      : [];
  });

export const CONVENTION_KEYS: ConventionKeys = [
  "generated",
  "layers",
  "testFiles",
  "fixtures",
  "casing",
  "vendored",
];

type ConventionsRefusedWhenEmpty = readonly [
  Extract<ConventionKey, "layers">,
  Extract<ConventionKey, "fixtures">,
  Extract<ConventionKey, "vendored">,
];

export type ConventionRefusedWhenEmpty = ConventionsRefusedWhenEmpty[number];

export const CONVENTIONS_REFUSED_WHEN_EMPTY: ConventionsRefusedWhenEmpty = [
  "layers",
  "fixtures",
  "vendored",
];

type EarlierFormKeys = readonly [
  Extract<ConventionKey, "testFiles">,
  Extract<ConventionKey, "fixtures">,
];

export type EarlierFormKey = EarlierFormKeys[number];

export const EARLIER_FORM_KEYS: EarlierFormKeys = ["testFiles", "fixtures"];

export type RewrittenSetting = Extract<ConventionKey, "layers"> | EarlierFormKey;

export type ConventionsReading = {
  readonly conventions: Conventions;
  readonly declared: readonly ConventionKey[];
  readonly earlierForms?: readonly EarlierFormKey[];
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
  vendored: [],
};
