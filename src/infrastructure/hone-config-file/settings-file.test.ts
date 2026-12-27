import { assert, describe, expect, it } from "vitest";

import {
  PROJECTION_KINDS,
  type VersionTwoSettingsFile,
} from "../../application/ports/settings/settings-file-format.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../domain/rule-set/identifier-types.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import {
  mapDocumentToSettingsFile,
  mapDocumentToSettingsText,
  mapSettingsToDocument,
  SETTINGS_FILE_FORMAT,
} from "./settings-file.ts";

const SMALLEST_DOCUMENT = { version: 2, ruleSets: {}, checks: {} };

const SMALLEST_FILE: VersionTwoSettingsFile = {
  exclude: [],
  ruleSets: [],
  checks: [],
  checkSettings: [],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
};

describe("mapDocumentToSettingsFile", () => {
  it("reads the smallest file with every default today's version 1 file gives", () => {
    const read = mapDocumentToSettingsFile({ document: SMALLEST_DOCUMENT });

    expect(read).toEqual({
      outcome: "ok",
      value: SMALLEST_FILE,
    });
  });

  it.each([
    {
      name: "the forfeiture",
      document: { version: 2, ruleSets: {}, checks: {}, forfeiture: "elsewhere" },
      file: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "elsewhere",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    },
    {
      name: "the forfeiture no-new-findings",
      document: { version: 2, ruleSets: {}, checks: {}, forfeiture: "no-new-findings" },
      file: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "no-new-findings",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    },
    {
      name: "the report output",
      document: { version: 2, ruleSets: {}, checks: {}, reportOutput: "counts" },
      file: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "counts",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    },
    {
      name: "the check editions",
      document: { version: 2, ruleSets: {}, checks: {}, checkEditions: "latest" },
      file: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "latest",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    },
    {
      name: "a declared ESLint config lookup",
      document: { version: 2, ruleSets: {}, checks: {}, eslintConfigLookup: "nearest-to-file" },
      file: {
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "declared", value: "nearest-to-file" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      },
    },
    {
      name: "the target",
      document: { version: 2, ruleSets: {}, checks: {}, target: "origin/main" },
      file: { ...SMALLEST_FILE, target: "origin/main" },
    },
  ] as const)("reads $name", ({ document, file }) => {
    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({ outcome: "ok", value: file });
  });

  it.each(PROJECTION_KINDS)("reads the %s projection kind", (kind) => {
    const document = { version: 2, ruleSets: {}, checks: {}, eslintProjectionKind: kind };

    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({
      outcome: "ok",
      value: { ...SMALLEST_FILE, eslintProjectionKind: kind },
    });
  });

  it.each([
    {
      name: "an excluded path",
      document: { version: 2, ruleSets: {}, checks: {}, exclude: ["vendor"] },
      path: "vendor",
      fileAt: (request: { readonly path: RepoPath }): VersionTwoSettingsFile => ({
        exclude: [request.path],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      }),
    },
    {
      name: "a rule set in a folder and one at the repository root",
      document: { version: 2, ruleSets: { team: "tools/hone-rules", local: "." }, checks: {} },
      path: "tools/hone-rules",
      fileAt: (request: {
        readonly path: RepoPath;
        readonly team: RuleSetName;
        readonly local: RuleSetName;
      }): VersionTwoSettingsFile => ({
        exclude: [],
        ruleSets: [
          {
            name: request.team,
            location: { location: "folder", path: request.path },
          },
          { name: request.local, location: { location: "repo-root" } },
        ],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      }),
    },
    {
      name: "a check run by an engine, one not run and one not adopted",
      document: {
        version: 2,
        ruleSets: { team: "tools/hone-rules" },
        checks: {
          "date-used-directly#clock-sources": "walker",
          "team/no-tmp-file#tmp-paths": "not-run",
          "loop-keyword#loop-statement": "not-adopted",
        },
      },
      path: "tools/hone-rules",
      fileAt: (request: {
        readonly path: RepoPath;
        readonly team: RuleSetName;
      }): VersionTwoSettingsFile => ({
        exclude: [],
        ruleSets: [
          {
            name: request.team,
            location: { location: "folder", path: request.path },
          },
        ],
        checks: [
          {
            address: { ruleSet: "hone", check: "date-used-directly#clock-sources" },
            state: { state: "run", engine: "walker" },
          },
          {
            address: { ruleSet: { name: request.team }, check: "no-tmp-file#tmp-paths" },
            state: { state: "not-run" },
          },
          {
            address: { ruleSet: "hone", check: "loop-keyword#loop-statement" },
            state: { state: "not-adopted" },
          },
        ],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      }),
    },
    {
      name: "an ESLint config root",
      document: { version: 2, ruleSets: {}, checks: {}, eslintConfigRoots: ["web"] },
      path: "web",
      fileAt: (request: { readonly path: RepoPath }): VersionTwoSettingsFile => ({
        exclude: [],
        ruleSets: [],
        checks: [],
        checkSettings: [],
        forfeiture: "this-run",
        forfeitureOverrides: [],
        reportOutput: "full",
        checkEditions: "pinned",
        eslintConfigLookup: { lookup: "detected" },
        eslintConfigRoots: [request.path],
        eslintProjectionKind: "mjs",
        target: undefined,
        conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      }),
    },
  ] as const)("reads $name", ({ document, path, fileAt }) => {
    const built = createRepoPath(path);
    assert(built.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const local = createRuleSetName("local");
    assert(local.outcome === "ok");
    const expected = fileAt({ path: built.value, team: team.value, local: local.value });

    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({ outcome: "ok", value: expected });
  });

  it("refuses an empty target as malformed", () => {
    const document = { version: 2, ruleSets: {}, checks: {}, target: "" };

    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["target"],
            refusal: { kind: "text-too-short", minimum: 1 },
          },
        ],
      },
    });
  });

  it("refuses a projection kind it does not know as malformed", () => {
    const document = { version: 2, ruleSets: {}, checks: {}, eslintProjectionKind: "d.mts" };

    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["eslintProjectionKind"],
            refusal: { kind: "value-not-allowed", allowed: ["mjs", "ts"] },
          },
        ],
      },
    });
  });

  it.each([
    {
      key: "checks",
      document: { version: 2, ruleSets: {}, checks: [{ folders: ["web"], engine: "eslint" }] },
      fault: {
        kind: "field-refused",
        path: ["checks"],
        refusal: { kind: "wrong-type", type: "object" },
      },
    },
    {
      key: "checkSettings",
      document: {
        version: 2,
        ruleSets: {},
        checks: {},
        checkSettings: [{ folders: ["web"], maximum: 40 }],
      },
      fault: {
        kind: "field-refused",
        path: ["checkSettings"],
        refusal: { kind: "wrong-type", type: "object" },
      },
    },
    {
      key: "one check's settings",
      document: {
        version: 2,
        ruleSets: {},
        checks: {},
        checkSettings: { "long-function#function-length": [{ folders: ["web"], maximum: 40 }] },
      },
      fault: {
        kind: "field-refused",
        path: ["checkSettings", "long-function#function-length"],
        refusal: { kind: "wrong-type", type: "object" },
      },
    },
    {
      key: "exclude",
      document: {
        version: 2,
        ruleSets: {},
        checks: {},
        exclude: [{ folders: ["web"], paths: ["dist"] }],
      },
      fault: {
        kind: "field-refused",
        path: ["exclude", 0],
        refusal: { kind: "wrong-type", type: "string" },
      },
    },
  ])("refuses a folder-scoped value for $key, naming the key", ({ document, fault }) => {
    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "malformed", faults: [fault] },
    });
  });

  it("reads a top-level generated key into the conventions it declares", () => {
    const read = mapDocumentToSettingsFile({
      document: {
        ...SMALLEST_DOCUMENT,
        generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
      },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        ...SMALLEST_FILE,
        conventions: {
          conventions: {
            ...DEFAULT_CONVENTIONS,
            generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
          },
          declared: ["generated"],
        },
      },
    });
  });

  it("hands the conventions and layers it declares to their own reading", () => {
    const read = mapDocumentToSettingsFile({
      document: {
        ...SMALLEST_DOCUMENT,
        layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
      },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        ...SMALLEST_FILE,
        conventions: {
          conventions: {
            ...DEFAULT_CONVENTIONS,
            layers: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: [] }],
          },
          declared: ["layers"],
        },
      },
    });
  });

  it("refuses layers in their earlier object form as needing the upgrade", () => {
    const document = { ...SMALLEST_DOCUMENT, layers: { domain: ["src/domain"] } };

    const file = mapDocumentToSettingsFile({ document });

    expect(file).toEqual({ outcome: "failed", error: { kind: "layers-object-form" } });
  });

  it("reads a top-level testFiles key into the conventions it declares", () => {
    const read = mapDocumentToSettingsFile({
      document: {
        ...SMALLEST_DOCUMENT,
        testFiles: {
          suffixes: ["spec"],
          folders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
      },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        ...SMALLEST_FILE,
        conventions: {
          conventions: {
            ...DEFAULT_CONVENTIONS,
            testFiles: {
              suffixes: ["spec"],
              folders: ["__tests__"],
              integrationSuffixes: ["integration"],
            },
          },
          declared: ["testFiles"],
          earlierForms: ["testFiles"],
        },
      },
    });
  });

  it("keeps tracker patterns on their check, as version 1 does", () => {
    const read = mapDocumentToSettingsFile({
      document: {
        ...SMALLEST_DOCUMENT,
        checkSettings: {
          "untracked-escape#directive-pointers": { trackerPatterns: ["^\\(spec-\\d+\\)$"] },
        },
      },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        ...SMALLEST_FILE,
        checkSettings: [
          {
            address: { ruleSet: "hone", check: "untracked-escape#directive-pointers" },
            values: { trackerPatterns: ["^\\(spec-\\d+\\)$"] },
          },
        ],
      },
    });
  });

  it.each([
    {
      name: "keys from an earlier version, refused like any other",
      document: { ...SMALLEST_DOCUMENT, clauses: {}, assessment: {} },
      fault: {
        kind: "malformed",
        faults: [{ kind: "settings-unknown", settings: ["clauses", "assessment"] }],
      },
    },
    {
      name: "version 1's setting name for confined outside dependencies",
      document: {
        ...SMALLEST_DOCUMENT,
        checkSettings: {
          "outside-import-past-a-boundary#import-or-require": { confinedPackages: ["uuid"] },
        },
      },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: [
              "checkSettings",
              "outside-import-past-a-boundary#import-or-require",
              "confinedPackages",
            ],
            refusal: { kind: "key-renamed", to: "confinedOutsideDependencies" },
          },
        ],
      },
    },

    {
      name: "a key the file does not define",
      document: { ...SMALLEST_DOCUMENT, numbers: [] },
      fault: {
        kind: "malformed",
        faults: [{ kind: "settings-unknown", settings: ["numbers"] }],
      },
    },
    {
      name: "a version other than 2",
      document: { ...SMALLEST_DOCUMENT, version: 1 },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["version"],
            refusal: { kind: "value-not-allowed", allowed: [2] },
          },
        ],
      },
    },
    {
      name: "a check address that is not <symptom>#<check>",
      document: { ...SMALLEST_DOCUMENT, checks: { "CD-15": "walker" } },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["checks", "CD-15"],
            refusal: { kind: "text-misformed", form: "listed-address" },
          },
        ],
      },
    },
    {
      name: "a check state that is no engine's name",
      document: { ...SMALLEST_DOCUMENT, checks: { "loop-keyword#loop-statement": "Walker" } },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["checks", "loop-keyword#loop-statement"],
            refusal: { kind: "text-misformed", form: "check-state" },
          },
        ],
      },
    },
    {
      name: "an exclude entry that is a glob",
      document: { ...SMALLEST_DOCUMENT, exclude: ["vendor/**"] },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["exclude", 0],
            refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
          },
        ],
      },
    },
    {
      name: "a forfeiture outside its three choices",
      document: { ...SMALLEST_DOCUMENT, forfeiture: "never" },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["forfeiture"],
            refusal: {
              kind: "value-not-allowed",
              allowed: ["this-run", "elsewhere", "no-new-findings"],
            },
          },
        ],
      },
    },
    {
      name: "a forfeiture override under elsewhere, which only the whole repository can choose",
      document: {
        ...SMALLEST_DOCUMENT,
        forfeitureOverrides: { elsewhere: ["loop-keyword#loop-statement"] },
      },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["forfeitureOverrides", "elsewhere"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      },
    },
    {
      name: "the version 1 report output failures-only, which version 2 calls actionable",
      document: { ...SMALLEST_DOCUMENT, reportOutput: "failures-only" },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["reportOutput"],
            refusal: {
              kind: "value-not-allowed",
              allowed: ["full", "actionable", "actionable-with-counts", "counts", "verdict-only"],
            },
          },
        ],
      },
    },
    {
      name: "a generated entry that names files anywhere, through the conventions reading",
      document: {
        ...SMALLEST_DOCUMENT,
        generated: [{ files: ["**/*.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      fault: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["generated", 0, "files", 0],
            refusal: { kind: "text-misformed", form: "generated-folder" },
          },
        ],
      },
    },
    {
      name: "a rule set named as Hone's own",
      document: { ...SMALLEST_DOCUMENT, ruleSets: { "hone-team": "tools/team" } },
      fault: { kind: "reserved-rule-set-name", name: "hone-team" },
    },
    {
      name: "Hone's own name before reserved folders and check addresses",
      document: {
        ...SMALLEST_DOCUMENT,
        ruleSets: { debt: "tools/debt", "hone-team": "tools/team" },
        checks: { "hone-team/loop-keyword#loop-statement": "walker" },
      },
      fault: { kind: "reserved-rule-set-name", name: "hone-team" },
    },
    {
      name: "a rule set named as a records kind folder, which its records folder would sit beside",
      document: { ...SMALLEST_DOCUMENT, ruleSets: { debt: "tools/debt" } },
      fault: { kind: "reserved-rule-set-name", name: "debt" },
    },
    {
      name: "a rule set whose name another extends",
      document: { ...SMALLEST_DOCUMENT, ruleSets: { team: "tools/team", "team-web": "tools/web" } },
      fault: { kind: "rule-set-name-collision", name: "team", other: "team-web" },
    },
  ] as const)("refuses $name", ({ document, fault }) => {
    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({ outcome: "failed", error: fault });
  });
});

describe("mapDocumentToSettingsFile, faults of several kinds at once", () => {
  it("gives the fields refused, then the unknown settings together, then the renamed ones", () => {
    const document = {
      ...SMALLEST_DOCUMENT,
      clauses: {},
      reportOutput: 7,
      assessment: {},
      checkSettings: {
        "outside-import-past-a-boundary#import-or-require": { confinedPackages: ["uuid"] },
        "loop-keyword#loops": "2",
      },
    };

    const read = mapDocumentToSettingsFile({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["checkSettings", "loop-keyword#loops"],
            refusal: { kind: "wrong-type", type: "object" },
          },
          {
            kind: "field-refused",
            path: ["reportOutput"],
            refusal: {
              kind: "value-not-allowed",
              allowed: ["full", "actionable", "actionable-with-counts", "counts", "verdict-only"],
            },
          },
          { kind: "settings-unknown", settings: ["clauses", "assessment"] },
          {
            kind: "field-refused",
            path: [
              "checkSettings",
              "outside-import-past-a-boundary#import-or-require",
              "confinedPackages",
            ],
            refusal: { kind: "key-renamed", to: "confinedOutsideDependencies" },
          },
        ],
      },
    });
  });

  it.each([
    {
      name: "a rule set's name",
      document: { ruleSets: { "My Rules": "tools/rules" } },
      path: ["ruleSets", "My Rules"],
      form: "rule-set-name",
    },
    {
      name: "where a rule set is",
      document: { ruleSets: { team: "/tools/rules" } },
      path: ["ruleSets", "team"],
      form: "rule-set-location",
    },
    {
      name: "the address of a check given settings",
      document: { checkSettings: { "CD-15": {} } },
      path: ["checkSettings", "CD-15"],
      form: "listed-address",
    },
    {
      name: "an ESLint config root",
      document: { eslintConfigRoots: ["apps/*"] },
      path: ["eslintConfigRoots", 0],
      form: "repo-path-without-wildcards",
    },
  ])("names the form that $name breaks, at its own key", ({ document, path, form }) => {
    const read = mapDocumentToSettingsFile({ document: { ...SMALLEST_DOCUMENT, ...document } });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [{ kind: "field-refused", path, refusal: { kind: "text-misformed", form } }],
      },
    });
  });
});

const createFullSettings = (request: {
  readonly team: RuleSetName;
  readonly local: RuleSetName;
  readonly vendor: RepoPath;
  readonly teamRules: RepoPath;
  readonly web: RepoPath;
  readonly domain: RepoPath;
  readonly adapters: RepoPath;
}): VersionTwoSettingsFile => ({
  exclude: [request.vendor],
  ruleSets: [
    { name: request.local, location: { location: "repo-root" } },
    {
      name: request.team,
      location: { location: "folder", path: request.teamRules },
    },
  ],
  checks: [
    {
      address: { ruleSet: "hone", check: "claimed-type#non-null-assertions" },
      state: { state: "run", engine: "eslint" },
    },
    {
      address: { ruleSet: "hone", check: "date-used-directly#clock-sources" },
      state: { state: "run", engine: "walker" },
    },
    {
      address: { ruleSet: "hone", check: "loop-keyword#loop-statement" },
      state: { state: "not-adopted" },
    },
    {
      address: { ruleSet: { name: request.team }, check: "no-tmp-file#tmp-paths" },
      state: { state: "not-run" },
    },
  ],
  checkSettings: [
    { address: { ruleSet: "hone", check: "branch-in-a-test#test-body" }, values: { edition: "2" } },
    {
      address: { ruleSet: "hone", check: "outside-import-past-a-boundary#import-or-require" },
      values: { confinedOutsideDependencies: ["uuid"] },
    },
  ],
  forfeiture: "elsewhere",
  forfeitureOverrides: [
    {
      address: { ruleSet: "hone", check: "date-used-directly#clock-sources" },
      forfeiture: "this-run",
    },
    {
      address: { ruleSet: "hone", check: "claimed-type#non-null-assertions" },
      forfeiture: "no-new-findings",
    },
  ],
  reportOutput: "counts",
  checkEditions: "latest",
  eslintConfigLookup: { lookup: "declared", value: "nearest-to-file" },
  eslintConfigRoots: [request.web],
  eslintProjectionKind: "ts",
  target: "origin/main",
  conventions: {
    conventions: {
      generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
      layers: [
        { name: "domain", role: "domain", folders: [request.domain], reaches: [] },
        {
          name: "adapters",
          role: "adapters",
          folders: [request.adapters],
          reaches: [],
        },
      ],
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      casing: [{ folders: [request.web], identifiers: { type: ["snake_case"] } }],
      vendored: [{ folder: request.web, outsideParty: "acme", version: "2.1.0" }],
    },
    declared: ["generated", "layers", "testFiles", "fixtures", "casing", "vendored"],
  },
});

describe("mapSettingsToDocument", () => {
  it("writes only the version, the rule sets and the checks for the smallest file, every default left out", () => {
    const wire = mapSettingsToDocument({ settings: SMALLEST_FILE, stated: [] });

    expect(wire).toEqual({
      version: 2,
      ruleSets: {},
      checks: {},
    });
  });

  it("writes every field of a full settings file", () => {
    const paths = {
      vendor: "vendor",
      teamRules: "tools/hone-rules",
      web: "web",
      domain: "src/domain",
      adapters: "src/adapters",
    };
    assert(areRepoPaths(paths));
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const local = createRuleSetName("local");
    assert(local.outcome === "ok");
    const fullFile = createFullSettings({ team: team.value, local: local.value, ...paths });

    const wire = mapSettingsToDocument({ settings: fullFile, stated: [] });

    expect(wire).toEqual({
      version: 2,
      ruleSets: { local: ".", team: "tools/hone-rules" },
      checks: {
        "claimed-type#non-null-assertions": "eslint",
        "date-used-directly#clock-sources": "walker",
        "loop-keyword#loop-statement": "not-adopted",
        "team/no-tmp-file#tmp-paths": "not-run",
      },
      checkSettings: {
        "branch-in-a-test#test-body": { edition: "2" },
        "outside-import-past-a-boundary#import-or-require": {
          confinedOutsideDependencies: ["uuid"],
        },
      },
      exclude: ["vendor"],
      eslintConfigRoots: ["web"],
      forfeiture: "elsewhere",
      forfeitureOverrides: {
        "this-run": ["date-used-directly#clock-sources"],
        "no-new-findings": ["claimed-type#non-null-assertions"],
      },
      reportOutput: "counts",
      checkEditions: "latest",
      eslintConfigLookup: "nearest-to-file",
      eslintProjectionKind: "ts",
      target: "origin/main",
      generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: [] },
      ],
      testFiles: [
        {
          folders: ["."],
          suffixes: ["spec"],
          testFolders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
      ],
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      casing: [{ folders: ["web"], identifiers: { type: ["snake_case"] } }],
      vendored: [{ folder: "web", outsideParty: "acme", version: "2.1.0" }],
    });
  });

  it("is read back by mapDocumentToSettingsFile as the same full settings file", () => {
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const teamRules = createRepoPath("tools/hone-rules");
    assert(teamRules.outcome === "ok");
    const web = createRepoPath("web");
    assert(web.outcome === "ok");
    const domain = createRepoPath("src/domain");
    assert(domain.outcome === "ok");
    const adapters = createRepoPath("src/adapters");
    assert(adapters.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const local = createRuleSetName("local");
    assert(local.outcome === "ok");
    const fullFile = createFullSettings({
      team: team.value,
      local: local.value,
      vendor: vendor.value,
      teamRules: teamRules.value,
      web: web.value,
      domain: domain.value,
      adapters: adapters.value,
    });

    const read = mapDocumentToSettingsFile({
      document: mapSettingsToDocument({ settings: fullFile, stated: [] }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: fullFile,
    });
  });

  it("is read back by mapDocumentToSettingsFile as the same smallest settings file", () => {
    const read = mapDocumentToSettingsFile({
      document: mapSettingsToDocument({ settings: SMALLEST_FILE, stated: [] }),
    });

    expect(read).toEqual({
      outcome: "ok",
      value: SMALLEST_FILE,
    });
  });
  it("writes a setting the team stated even where it holds the default", () => {
    const wire = mapSettingsToDocument({
      settings: SMALLEST_FILE,
      stated: ["forfeiture", "reportOutput", "checkEditions"],
    });

    expect(wire).toEqual({
      version: 2,
      ruleSets: {},
      checks: {},
      forfeiture: "this-run",
      reportOutput: "full",
      checkEditions: "pinned",
    });
  });

  it.each([
    { stated: "forfeiture", written: { forfeiture: "this-run" } },
    { stated: "reportOutput", written: { reportOutput: "full" } },
    { stated: "checkEditions", written: { checkEditions: "pinned" } },
    { stated: "exclude", written: { exclude: [] } },
    { stated: "eslintConfigRoots", written: { eslintConfigRoots: [] } },
    { stated: "checkSettings", written: { checkSettings: {} } },
  ] as const)("writes only $stated when only $stated is stated", ({ stated, written }) => {
    const wire = mapSettingsToDocument({ settings: SMALLEST_FILE, stated: [stated] });

    expect(wire).toStrictEqual({ version: 2, ruleSets: {}, checks: {}, ...written });
  });

  it("keeps the order the rule sets and checks are given in", () => {
    const teamRules = createRepoPath("tools/hone-rules");
    assert(teamRules.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const local = createRuleSetName("local");
    assert(local.outcome === "ok");
    const unsortedFile: VersionTwoSettingsFile = {
      ...SMALLEST_FILE,
      ruleSets: [
        { name: team.value, location: { location: "folder", path: teamRules.value } },
        { name: local.value, location: { location: "repo-root" } },
      ],
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#loop-statement" },
          state: { state: "not-adopted" },
        },
        {
          address: { ruleSet: "hone", check: "date-used-directly#clock-sources" },
          state: { state: "run", engine: "walker" },
        },
      ],
    };
    const givenOrderText = `{
  "version": 2,
  "ruleSets": {
    "team": "tools/hone-rules",
    "local": "."
  },
  "checks": {
    "loop-keyword#loop-statement": "not-adopted",
    "date-used-directly#clock-sources": "walker"
  }
}
`;

    const text = mapDocumentToSettingsText({
      document: mapSettingsToDocument({ settings: unsortedFile, stated: [] }),
      layoutText: givenOrderText,
    });

    expect(text).toBe(givenOrderText);
  });

  it("writes the settings the team stated in the team's order, then the rest", () => {
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const givenOrderText = `{
  "checkEditions": "pinned",
  "checks": {},
  "version": 2,
  "ruleSets": {},
  "exclude": [
    "vendor"
  ]
}
`;

    const text = mapDocumentToSettingsText({
      document: mapSettingsToDocument({
        settings: { ...SMALLEST_FILE, exclude: [vendor.value] },
        stated: ["checkEditions", "checks", "version"],
      }),
      layoutText: givenOrderText,
    });

    expect(text).toBe(givenOrderText);
  });
});

describe("mapDocumentToSettingsText", () => {
  it("writes a team's four-space, CRLF file back as it was: stated defaults, key order and list order kept", () => {
    const layoutText =
      '{\r\n    "version": 2,\r\n    "checks": {\r\n        "loop-keyword#loop-statement": "walker",\r\n        "date-used-directly#clock-sources": "walker"\r\n    },\r\n    "ruleSets": {\r\n        "team": "tools/hone-rules"\r\n    },\r\n    "forfeiture": "this-run",\r\n    "exclude": [\r\n        "vendor",\r\n        "build"\r\n    ]\r\n}\r\n';
    const document = {
      version: 2,
      checks: {
        "loop-keyword#loop-statement": "walker",
        "date-used-directly#clock-sources": "walker",
      },
      ruleSets: { team: "tools/hone-rules" },
      forfeiture: "this-run",
      exclude: ["vendor", "build"],
    };

    const text = mapDocumentToSettingsText({ document, layoutText });

    expect(text).toBe(layoutText);
  });

  it.each([
    {
      layout: "tab indentation with no closing line ending",
      layoutText: '{\n\t"version": 1\n}',
      written: '{\n\t"version": 2\n}',
    },
    {
      layout: "one line, which states no indentation",
      layoutText: '{ "version": 1 }\n',
      written: '{\n  "version": 2\n}\n',
    },
  ])("writes in the layout of $layout", ({ layoutText, written }) => {
    const document = { version: 2 };

    const text = mapDocumentToSettingsText({ document, layoutText });

    expect(text).toBe(written);
  });
});

describe("SETTINGS_FILE_FORMAT", () => {
  it("reads layers in their earlier object form from the settings document", () => {
    const document = { version: 2, layers: { domain: ["src/domain"] } };

    const reading = SETTINGS_FILE_FORMAT.readLayersObjectForm({ document });

    expect(reading).toEqual({ kind: "object-form", layers: { domain: ["src/domain"] } });
  });

  it("puts the listed layers in the settings document in place of the object form", () => {
    const document = { version: 2, layers: { domain: ["src/domain"] } };

    const mapped = SETTINGS_FILE_FORMAT.mapLayersToDocument({
      document,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });

    expect(mapped).toStrictEqual({
      version: 2,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
  });

  it("writes the listed layers where the object form stood, in the file's own key order", () => {
    const mapped = SETTINGS_FILE_FORMAT.mapLayersToDocument({
      document: { checks: {}, layers: { domain: ["src/domain"] }, version: 2 },
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });

    const written = SETTINGS_FILE_FORMAT.mapDocumentToText({
      document: mapped,
      layoutText: "{}\n",
    });

    expect(written).toBe(
      '{\n  "checks": {},\n  "layers": [\n    {\n      "name": "domain",\n      "role": "domain",\n      "folders": [\n        "src/domain"\n      ]\n    }\n  ],\n  "version": 2\n}\n',
    );
  });
});
