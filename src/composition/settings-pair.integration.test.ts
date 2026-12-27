import { assert, describe, expect, it, vi } from "vitest";

import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import { readDocumentFields } from "../infrastructure/content-files/document-fields.ts";
import { readBoundCatalogue } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createSettingsSourcesFactory } from "../infrastructure/hone-config-file/settings-sources.ts";
import { statedAuthorisedLocationWireSchema } from "../infrastructure/hone-records-folder/records-wire.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { readVersionOneAdditions } from "../infrastructure/upgrade/version-one-clauses/version-one-additions.ts";
import { readRunSettings } from "../infrastructure/upgrade/version-one-settings/run-settings-reader.ts";
import { createRunnerEngines } from "./runner-engines.ts";
import { createDiskSelectionRepository } from "./selection-repository.ts";
import { createVersionTwoStages } from "./version-two-stages.ts";

const RUNNER_ENGINES = createRunnerEngines({ runnerModuleOf: runnerModuleAt });

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const INSTALL_ROOT = path.join({ segments: [import.meta.dirname, "..", ".."] });

const directory = createDefaultDirectoryPort({});

const BEFORE_ROOT = path.join({
  segments: [INSTALL_ROOT, "artefacts", "settings-pair-version-one"],
});

const VERSION_ONE_SELECTION_TEXT =
  '{\n  "version": 1,\n  "ruleSets": { "team": "tools/disciplines" },\n  "clauses": {\n    "CD-17#clock-sources": "audit",\n    "CD-2#cast-expressions": "audit",\n    "CD-2#non-null-assertions": "eslint",\n    "CD-5#comments-directives": "audit",\n    "CD-19#import-boundaries": "audit",\n    "CD-27#test-body-logic": "audit",\n    "CD-15#loops": "not-adopted"\n  },\n  "clauseSettings": {\n    "CD-5#comments-directives": { "trackerPatterns": ["^\\\\(spec-\\\\d+\\\\)$"] },\n    "CD-19#import-boundaries": { "confinedPackages": ["uuid"] },\n    "CD-27#test-body-logic": { "edition": "2" }\n  },\n  "assessment": { "forfeiture": "elsewhere" },\n  "fileExceptionWhyChains": "optional",\n  "exclude": ["vendor"]\n}\n';

const AFTER_ROOT = path.join({
  segments: [INSTALL_ROOT, "artefacts", "settings-pair-version-two"],
});

const VERSION_TWO_SETTINGS_TEXT =
  '{\n  "version": 2,\n  "exclude": ["vendor"],\n  "ruleSets": { "team": "tools/hone-rules" },\n  "checks": {\n    "date-used-directly#clock-sources": "walker",\n    "claimed-type#unlisted-cast-site": "walker",\n    "claimed-type#non-null-assertions": "eslint",\n    "untracked-escape#directive-pointers": "walker",\n    "outside-import-past-a-boundary#import-or-require": "walker",\n    "branch-in-a-test#test-body": "walker",\n    "computed-value-in-a-test#test-body": "walker",\n    "rebinding#test-body": "walker",\n    "text-past-its-reader#test-body": "walker",\n    "throw-or-catch-in-a-test#try-block": "walker",\n    "double-with-a-body#logic-in-a-passed-function": "walker",\n    "loop-keyword#loop-statement": "not-adopted"\n  },\n  "checkSettings": {\n    "untracked-escape#directive-pointers": { "trackerPatterns": ["^\\\\(spec-\\\\d+\\\\)$"] },\n    "outside-import-past-a-boundary#import-or-require": { "confinedOutsideDependencies": ["uuid"] },\n    "branch-in-a-test#test-body": { "edition": "2" },\n    "computed-value-in-a-test#test-body": { "edition": "2" },\n    "rebinding#test-body": { "edition": "2" },\n    "text-past-its-reader#test-body": { "edition": "2" },\n    "throw-or-catch-in-a-test#try-block": { "edition": "2" },\n    "double-with-a-body#logic-in-a-passed-function": { "edition": "2" }\n  },\n  "forfeiture": "elsewhere"\n}\n';

const writeSettingsFile = (request: {
  readonly root: AbsolutePath;
  readonly name: string;
  readonly text: string;
}) => {
  directory.create({ path: request.root });
  return fileText.write({
    path: path.join({ segments: [request.root, request.name] }),
    text: request.text,
  });
};

const WALKER_ROOT = path.join({
  segments: [import.meta.dirname, "..", "infrastructure", "engines", "walker"],
});

const ESLINT_ROOT = path.join({
  segments: [import.meta.dirname, "..", "infrastructure", "engines", "eslint"],
});

const FILE_ANCHOR = { kind: "file" };

const CLOCK_SOURCES = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-17",
  clause: "clock-sources",
};

const CAST_EXPRESSIONS = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-2",
  clause: "cast-expressions",
};

const NON_NULL_ASSERTIONS = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-2",
  clause: "non-null-assertions",
};

const COMMENTS_DIRECTIVES = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-5",
  clause: "comments-directives",
};

const IMPORT_BOUNDARIES = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-19",
  clause: "import-boundaries",
};

const TEST_BODY_LOGIC = {
  ruleSet: TOOL_RULE_SET,
  discipline: "CD-27",
  clause: "test-body-logic",
};

const CLOCK_SOURCES_PIECE = {
  anchor: FILE_ANCHOR,
  pieceRoot: path.join({ segments: [WALKER_ROOT, "date-used-directly", "clock-sources"] }),
  settings: { module: "clock-sources.ts" },
  edition: "1",
};

const CAST_EXPRESSIONS_PIECE = {
  anchor: FILE_ANCHOR,
  pieceRoot: path.join({ segments: [WALKER_ROOT, "claimed-type", "unlisted-cast-site"] }),
  settings: {
    module: "cast-expressions.ts",
    escapingDirectives: ["@ts-expect-error", "@ts-ignore", "@ts-nocheck"],
  },
  edition: "1",
};

const NON_NULL_ASSERTIONS_PIECE = {
  anchor: { kind: "keyword", keyword: "!" },
  pieceRoot: path.join({ segments: [ESLINT_ROOT, "claimed-type", "non-null-assertions"] }),
  settings: {
    pluginNamespace: "hone-cd2",
    reuses: "eslint",
    rule: "no-restricted-syntax",
  },
  edition: "1",
};

const COMMENTS_DIRECTIVES_PIECE = {
  anchor: FILE_ANCHOR,
  pieceRoot: path.join({ segments: [WALKER_ROOT, "untracked-escape", "directive-pointers"] }),
  settings: { module: "comments-directives.ts" },
  edition: "1",
};

const IMPORT_BOUNDARIES_PIECE = {
  anchor: FILE_ANCHOR,
  pieceRoot: path.join({
    segments: [WALKER_ROOT, "outside-import-past-a-boundary", "import-or-require"],
  }),
  settings: { module: "import-boundaries.ts" },
  edition: "1",
};

const TEST_BODY_LOGIC_PIECE = {
  anchor: FILE_ANCHOR,
  pieceRoot: path.join({ segments: [WALKER_ROOT, "branch-in-a-test", "test-body"] }),
  settings: { module: "test-body-logic.ts" },
  edition: "2",
};

const TRACKER_SETTINGS = { trackerPatterns: ["^\\(spec-\\d+\\)$"] };

const CONFINED_SETTINGS = { confinedOutsideDependencies: ["uuid"] };

const VERSION_ONE_BINDING_ROWS = [
  {
    position: 0,
    binding: {
      mechanism: "walker",
      clause: { address: CLOCK_SOURCES, ...CLOCK_SOURCES_PIECE, clauseSettings: {} },
    },
  },
  {
    position: 1,
    binding: {
      mechanism: "walker",
      clause: { address: CAST_EXPRESSIONS, ...CAST_EXPRESSIONS_PIECE, clauseSettings: {} },
    },
  },
  {
    position: 2,
    binding: {
      mechanism: "eslint",
      clause: {
        address: NON_NULL_ASSERTIONS,
        ...NON_NULL_ASSERTIONS_PIECE,
        settings: {
          ...NON_NULL_ASSERTIONS_PIECE.settings,
          authoredCheck: "claimed-type#non-null-assertions",
        },
        clauseSettings: {},
      },
    },
  },
  {
    position: 3,
    binding: {
      mechanism: "walker",
      clause: {
        address: COMMENTS_DIRECTIVES,
        ...COMMENTS_DIRECTIVES_PIECE,
        clauseSettings: TRACKER_SETTINGS,
      },
    },
  },
  {
    position: 4,
    binding: {
      mechanism: "walker",
      clause: {
        address: IMPORT_BOUNDARIES,
        ...IMPORT_BOUNDARIES_PIECE,
        clauseSettings: CONFINED_SETTINGS,
      },
    },
  },
  {
    position: 5,
    binding: {
      mechanism: "walker",
      clause: { address: TEST_BODY_LOGIC, ...TEST_BODY_LOGIC_PIECE, clauseSettings: {} },
    },
  },
];

const TEST_BODY_FORMS = {
  "branching-with-if": "branch-in-a-test#test-body",
  "a-ternary": "branch-in-a-test#test-body",
  "a-short-circuit": "branch-in-a-test#test-body",
  "an-optional-chain-after-an-index": "branch-in-a-test#test-body",
  "an-optional-chain-on-a-mock-call": "branch-in-a-test#test-body",
  "an-optional-chain-on-a-mock-result": "branch-in-a-test#test-body",
  "an-optional-chain-on-a-property": "branch-in-a-test#test-body",
  "an-optional-call": "branch-in-a-test#test-body",
  "a-switch": "branch-in-a-test#test-body",
  "a-method-that-picks-or-tests-an-element": "computed-value-in-a-test#test-body",
  "a-method-that-computes-a-value": "computed-value-in-a-test#test-body",
  "a-method-that-mutates": "computed-value-in-a-test#test-body",
  "merging-objects": "computed-value-in-a-test#test-body",
  "building-an-object-from-entries": "computed-value-in-a-test#test-body",
  "building-an-array-from-a-length": "computed-value-in-a-test#test-body",
  "a-math-call": "computed-value-in-a-test#test-body",
  "building-an-expected-value-from-a-template": "computed-value-in-a-test#test-body",
  "a-let": "rebinding#test-body",
  "a-call-passed-to-expect": "call-inside-an-assertion#test-body",
  "serialising-or-parsing-json": "text-past-its-reader#test-body",
  "a-try-block": "throw-or-catch-in-a-test#try-block",
  "logic-inside-a-function-the-test-passes-on": "double-with-a-body#logic-in-a-passed-function",
  "an-assertion-straight-after-a-step": "test-steps-run-together#test-body",
  "arrange-and-act-in-one-paragraph": "test-steps-run-together#test-body",
  "a-step-after-the-first-assertion": "test-steps-run-together#test-body",
  "a-call-repeated-with-the-same-arguments": "value-built-twice#test-body",
  "a-partial-object-match": "part-of-a-value-asserted#test-body",
  "a-type-only-match": "part-of-a-value-asserted#test-body",
  "a-module-constant-one-test-reads": "value-outside-its-test#test-body",
};

const ONE_EDITION = { declared: ["1"], default: "1", latest: "1" };

const TWO_EDITIONS = { declared: ["1", "2"], default: "1", latest: "2" };

const FOUR_EDITIONS = { declared: ["1", "2", "3", "4"], default: "1", latest: "4" };

const TEST_BODY_EDITIONS = { declared: ["1", "2", "3", "4", "5"], default: "1", latest: "5" };

const VERSION_TWO_SELECTED = [
  {
    position: 0,
    binding: {
      address: "date-used-directly#clock-sources",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...CLOCK_SOURCES_PIECE,
      forms: {},
      settingValues: {},
    },
    editions: TWO_EDITIONS,
  },
  {
    position: 1,
    binding: {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...CAST_EXPRESSIONS_PIECE,
      forms: { "a-cast-through-unknown": "claimed-type#unlisted-cast-site" },
      conventions: ["generated"],
      settingValues: {},
      findingSpecificsFrom: { "target-type": "2" },
    },
    editions: TWO_EDITIONS,
  },
  {
    position: 2,
    binding: {
      address: "claimed-type#non-null-assertions",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      ...NON_NULL_ASSERTIONS_PIECE,
      checkOptions: {
        kind: "non-null-assertions",
        rejects: ["asserted-value", "asserted-assignment"],
      },
      forms: {},
      conventions: ["generated"],
      settingValues: {},
    },
    editions: ONE_EDITION,
  },
  {
    position: 3,
    binding: {
      address: "untracked-escape#directive-pointers",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...COMMENTS_DIRECTIVES_PIECE,
      forms: {},
      settingValues: {
        trackerPatterns: {
          kind: "located-pattern-list",
          value: [{ place: "outside", pattern: /^\(spec-\d+\)$/ }],
        },
      },
    },
    editions: ONE_EDITION,
  },
  {
    position: 4,
    binding: {
      address: "outside-import-past-a-boundary#import-or-require",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...IMPORT_BOUNDARIES_PIECE,
      forms: {},
      settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["uuid"] } },
    },
    editions: FOUR_EDITIONS,
  },
  {
    position: 5,
    binding: {
      address: "branch-in-a-test#test-body",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
  {
    position: 6,
    binding: {
      address: "computed-value-in-a-test#test-body",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
  {
    position: 7,
    binding: {
      address: "rebinding#test-body",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
  {
    position: 8,
    binding: {
      address: "text-past-its-reader#test-body",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
  {
    position: 9,
    binding: {
      address: "throw-or-catch-in-a-test#try-block",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
  {
    position: 10,
    binding: {
      address: "double-with-a-body#logic-in-a-passed-function",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      ...TEST_BODY_LOGIC_PIECE,
      scope: "tests",
      forms: TEST_BODY_FORMS,
      settingValues: {},
    },
    editions: TEST_BODY_EDITIONS,
  },
];

const VERSION_ONE_CLAUSE_ROOT_ROWS = [
  {
    position: 0,
    clauseRoot: {
      clause: CLOCK_SOURCES,
      ruleSetRoot: INSTALL_ROOT,
      checks: [{ name: "clock-sources", symptom: { name: "date-used-directly" } }],
    },
  },
  {
    position: 1,
    clauseRoot: {
      clause: CAST_EXPRESSIONS,
      ruleSetRoot: INSTALL_ROOT,
      checks: [{ name: "unlisted-cast-site", symptom: { name: "claimed-type" } }],
    },
  },
  {
    position: 2,
    clauseRoot: {
      clause: NON_NULL_ASSERTIONS,
      ruleSetRoot: INSTALL_ROOT,
      checks: [{ name: "non-null-assertions", symptom: { name: "claimed-type" } }],
    },
  },
  {
    position: 3,
    clauseRoot: {
      clause: COMMENTS_DIRECTIVES,
      ruleSetRoot: INSTALL_ROOT,
      checks: [{ name: "directive-pointers", symptom: { name: "untracked-escape" } }],
    },
  },
  {
    position: 4,
    clauseRoot: {
      clause: IMPORT_BOUNDARIES,
      ruleSetRoot: INSTALL_ROOT,
      checks: [{ name: "import-or-require", symptom: { name: "outside-import-past-a-boundary" } }],
    },
  },
  {
    position: 5,
    clauseRoot: {
      clause: TEST_BODY_LOGIC,
      ruleSetRoot: INSTALL_ROOT,
      checks: [
        { name: "test-body", symptom: { name: "branch-in-a-test" } },
        { name: "test-body", symptom: { name: "computed-value-in-a-test" } },
        { name: "logic-in-a-passed-function", symptom: { name: "double-with-a-body" } },
        { name: "test-body", symptom: { name: "rebinding" } },
        { name: "test-body", symptom: { name: "text-past-its-reader" } },
        { name: "try-block", symptom: { name: "throw-or-catch-in-a-test" } },
      ],
    },
  },
];

const UNREAD_GIT_PORTS = {
  git: {
    trackedEntries: vi.fn<GitPort["trackedEntries"]>(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
    changedSince: vi.fn<GitPort["changedSince"]>(),
    textInBase: vi.fn<GitPort["textInBase"]>(),
    renamedSince: vi.fn<GitPort["renamedSince"]>(),
  },
  gitCommit: {
    readCommit: vi.fn<GitCommitPort["readCommit"]>(),
    readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
  },
  gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
};

const RUN_SETTINGS = { reportOutput: "full", assessment: { forfeiture: "elsewhere" } };

const AVAILABLE_CHECKS = [
  {
    position: 0,
    name: "cast-to-any",
    engines: [{ name: "walker" }],
  },
  {
    position: 1,
    name: "stub-implementation",
    engines: [{ name: "walker" }, { name: "eslint" }],
  },
  {
    position: 2,
    name: "parameter-reassignment",
    engines: [{ name: "eslint" }, { name: "oxlint" }],
  },
  {
    position: 3,
    name: "throw-statement",
    engines: [{ name: "walker" }, { name: "eslint" }],
  },
];

describe("the plan's version 1 and version 2 files through the settings pipeline", () => {
  it.each(VERSION_ONE_BINDING_ROWS)(
    "version 1 gives as binding $position a clause's binding with its clause settings, edition, anchor and piece root",
    ({ position, binding }) => {
      const installRoot = path.resolve({ path: INSTALL_ROOT });
      assert(installRoot.outcome === "ok", "the install root resolves");
      const beforeRoot = path.resolve({ path: BEFORE_ROOT });
      assert(beforeRoot.outcome === "ok", "the version 1 root resolves");
      const written = writeSettingsFile({
        root: beforeRoot.value,
        name: "disciplines.json",
        text: VERSION_ONE_SELECTION_TEXT,
      });
      assert(written.outcome === "ok");
      const selectionFile = createRepoPath("disciplines.json");
      assert(selectionFile.outcome === "ok");

      const reading = createDiskSelectionRepository({
        repoRoot: beforeRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
        fileText,
        path,
        selectionFile: selectionFile.value,
      }).read();

      assert(reading.outcome === "ok", "the plan's version 1 file loads");
      expect(reading.value.bindings).toHaveLength(6);
      expect(reading.value.bindings[position]).toEqual(binding);
    },
  );

  it("version 1 gives its selected clauses, not-adopted clauses, not-run clauses and editions", () => {
    const installRoot = path.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok", "the install root resolves");
    const beforeRoot = path.resolve({ path: BEFORE_ROOT });
    assert(beforeRoot.outcome === "ok", "the version 1 root resolves");
    const written = writeSettingsFile({
      root: beforeRoot.value,
      name: "disciplines.json",
      text: VERSION_ONE_SELECTION_TEXT,
    });
    assert(written.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const reading = createDiskSelectionRepository({
      repoRoot: beforeRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText,
      path,
      selectionFile: selectionFile.value,
    }).read();

    assert(reading.outcome === "ok", "the plan's version 1 file loads");
    expect(reading.value.selection).toEqual({
      selected: [
        { address: CLOCK_SOURCES, mechanism: "walker", exceptions: "allowed" },
        { address: CAST_EXPRESSIONS, mechanism: "walker", exceptions: "allowed" },
        { address: NON_NULL_ASSERTIONS, mechanism: "eslint", exceptions: "allowed" },
        { address: COMMENTS_DIRECTIVES, mechanism: "walker", exceptions: "allowed" },
        { address: IMPORT_BOUNDARIES, mechanism: "walker", exceptions: "allowed" },
        { address: TEST_BODY_LOGIC, mechanism: "walker", exceptions: "allowed" },
      ],
      uncovered: [
        {
          ruleSet: TOOL_RULE_SET,
          discipline: "CD-27",
          clause: "focused-tests",
        },
        {
          ruleSet: TOOL_RULE_SET,
          discipline: "CD-27",
          clause: "skipped-tests",
        },
      ],
      notAdopted: [{ ruleSet: TOOL_RULE_SET, discipline: "CD-15", clause: "loops" }],
      notRun: [],
      editions: [
        { address: CLOCK_SOURCES, mechanism: "walker", edition: "1", latest: "2" },
        { address: CAST_EXPRESSIONS, mechanism: "walker", edition: "1", latest: "2" },
        { address: IMPORT_BOUNDARIES, mechanism: "walker", edition: "1", latest: "4" },
        { address: TEST_BODY_LOGIC, mechanism: "walker", edition: "2", latest: "5" },
      ],
    });
  });

  it.each(VERSION_ONE_CLAUSE_ROOT_ROWS)(
    "version 1 gives as clause root $position a clause's checks and rule set root, with its excluded paths",
    ({ position, clauseRoot }) => {
      const installRoot = path.resolve({ path: INSTALL_ROOT });
      assert(installRoot.outcome === "ok", "the install root resolves");
      const beforeRoot = path.resolve({ path: BEFORE_ROOT });
      assert(beforeRoot.outcome === "ok", "the version 1 root resolves");
      const written = writeSettingsFile({
        root: beforeRoot.value,
        name: "disciplines.json",
        text: VERSION_ONE_SELECTION_TEXT,
      });
      assert(written.outcome === "ok");
      const selectionFile = createRepoPath("disciplines.json");
      assert(selectionFile.outcome === "ok");

      const reading = createDiskSelectionRepository({
        repoRoot: beforeRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
        fileText,
        path,
        selectionFile: selectionFile.value,
      }).read();

      assert(reading.outcome === "ok", "the plan's version 1 file loads");
      expect(reading.value.clauseRoots).toHaveLength(6);
      expect(reading.value.clauseRoots[position]).toEqual(clauseRoot);
      expect(reading.value.excluded).toEqual(["vendor"]);
    },
  );

  it.each(VERSION_TWO_SELECTED)(
    "version 2 selects as check $position the check, binding and editions version 1 gives it",
    ({ position, binding, editions }) => {
      const installRoot = path.resolve({ path: INSTALL_ROOT });
      assert(installRoot.outcome === "ok", "the install root resolves");
      const afterRoot = path.resolve({ path: AFTER_ROOT });
      assert(afterRoot.outcome === "ok", "the version 2 root resolves");
      const writtenAfter = writeSettingsFile({
        root: afterRoot.value,
        name: "hone.config.json",
        text: VERSION_TWO_SETTINGS_TEXT,
      });
      assert(writtenAfter.outcome === "ok");
      const catalogue = readBoundCatalogue({
        readAdditions: readVersionOneAdditions,
        ruleSet: TOOL_RULE_SET,
        inheritedRecordKinds: [],
        directory,
        fileText,
        path,
        ruleSetRoot: installRoot.value,
        installRoot: installRoot.value,
      });
      assert(catalogue.outcome === "ok", "this repository's catalogue reads");
      assert(catalogue.value.held === "catalogue", "this repository holds a catalogue");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const stages = createVersionTwoStages({
        settingsFile: settingsFile.value,
        ports: {
          fileText,
          path,
          modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
          namedEngine: RUNNER_ENGINES.namedEngine,
          ...UNREAD_GIT_PORTS,
          directory,
          recordsSourceOf: vi.fn<RecordsSourceOf>(),
          recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
          settingsSourcesOf: createSettingsSourcesFactory({
            readAdditions: readVersionOneAdditions,
          }),
        },
        locations: {
          repoRoot: afterRoot.value,
          installRoot: installRoot.value,
          moduleExtension: ".ts",
        },
      });

      const settings = stages.settings({ catalogue: catalogue.value.catalogue });

      assert(settings.outcome === "ok", "the plan's version 2 file loads");
      const selected = settings.value.selection.selected[position];
      assert.isDefined(selected);
      expect(selected.binding).toEqual(binding);
      expect(selected.exceptions).toBe("allowed");
      expect(selected.editions).toEqual(editions);
    },
  );

  it("version 2 selects as many checks, runs them all, excludes the same paths and leaves the selection without an uncovered field", () => {
    const installRoot = path.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok", "the install root resolves");
    const afterRoot = path.resolve({ path: AFTER_ROOT });
    assert(afterRoot.outcome === "ok", "the version 2 root resolves");
    const writtenAfter = writeSettingsFile({
      root: afterRoot.value,
      name: "hone.config.json",
      text: VERSION_TWO_SETTINGS_TEXT,
    });
    assert(writtenAfter.outcome === "ok");
    const catalogue = readBoundCatalogue({
      readAdditions: readVersionOneAdditions,
      ruleSet: TOOL_RULE_SET,
      inheritedRecordKinds: [],
      directory,
      fileText,
      path,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
    });
    assert(catalogue.outcome === "ok", "this repository's catalogue reads");
    assert(catalogue.value.held === "catalogue", "this repository holds a catalogue");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: {
        fileText,
        path,
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        namedEngine: RUNNER_ENGINES.namedEngine,
        ...UNREAD_GIT_PORTS,
        directory,
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        settingsSourcesOf: createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions }),
      },
      locations: {
        repoRoot: afterRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({ catalogue: catalogue.value.catalogue });

    assert(settings.outcome === "ok", "the plan's version 2 file loads");
    expect(settings.value.selection.selected).toHaveLength(11);
    expect(settings.value.selection.notRun).toEqual([]);
    expect(settings.value.selection.excluded).toEqual(["vendor"]);
    expect(settings.value.selection.eslintConfigRoots).toEqual([]);
    expect("uncovered" in settings.value.selection).toBe(false);
    expect(settings.value.available).toHaveLength(4);
  });

  it("version 2 leaves the same clause not adopted", () => {
    const installRoot = path.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok", "the install root resolves");
    const afterRoot = path.resolve({ path: AFTER_ROOT });
    assert(afterRoot.outcome === "ok", "the version 2 root resolves");
    const writtenAfter = writeSettingsFile({
      root: afterRoot.value,
      name: "hone.config.json",
      text: VERSION_TWO_SETTINGS_TEXT,
    });
    assert(writtenAfter.outcome === "ok");
    const catalogue = readBoundCatalogue({
      readAdditions: readVersionOneAdditions,
      ruleSet: TOOL_RULE_SET,
      inheritedRecordKinds: [],
      directory,
      fileText,
      path,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
    });
    assert(catalogue.outcome === "ok", "this repository's catalogue reads");
    assert(catalogue.value.held === "catalogue", "this repository holds a catalogue");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: {
        fileText,
        path,
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        namedEngine: RUNNER_ENGINES.namedEngine,
        ...UNREAD_GIT_PORTS,
        directory,
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        settingsSourcesOf: createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions }),
      },
      locations: {
        repoRoot: afterRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({ catalogue: catalogue.value.catalogue });

    assert(settings.outcome === "ok", "the plan's version 2 file loads");
    expect(settings.value.selection.notAdopted).toHaveLength(1);
    const [loops] = settings.value.selection.notAdopted;
    assert.isDefined(loops);
    expect(loops.address).toEqual({ ruleSet: TOOL_RULE_SET, check: "loop-keyword#loop-statement" });
    expect(loops.choice).toEqual({ state: "not-adopted" });
  });

  it("version 1 gives its run settings", () => {
    const beforeRoot = path.resolve({ path: BEFORE_ROOT });
    assert(beforeRoot.outcome === "ok", "the version 1 root resolves");
    const written = writeSettingsFile({
      root: beforeRoot.value,
      name: "disciplines.json",
      text: VERSION_ONE_SELECTION_TEXT,
    });
    assert(written.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const settings = readRunSettings({
      fileText,
      repoRoot: beforeRoot.value,
      selectionFile: selectionFile.value,
    });

    expect(settings).toEqual({
      outcome: "ok",
      value: RUN_SETTINGS,
    });
  });

  it("version 2 gives the same run settings", () => {
    const installRoot = path.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok", "the install root resolves");
    const afterRoot = path.resolve({ path: AFTER_ROOT });
    assert(afterRoot.outcome === "ok", "the version 2 root resolves");
    const writtenAfter = writeSettingsFile({
      root: afterRoot.value,
      name: "hone.config.json",
      text: VERSION_TWO_SETTINGS_TEXT,
    });
    assert(writtenAfter.outcome === "ok");
    const catalogue = readBoundCatalogue({
      readAdditions: readVersionOneAdditions,
      ruleSet: TOOL_RULE_SET,
      inheritedRecordKinds: [],
      directory,
      fileText,
      path,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
    });
    assert(catalogue.outcome === "ok", "this repository's catalogue reads");
    assert(catalogue.value.held === "catalogue", "this repository holds a catalogue");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: {
        fileText,
        path,
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        namedEngine: RUNNER_ENGINES.namedEngine,
        ...UNREAD_GIT_PORTS,
        directory,
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        settingsSourcesOf: createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions }),
      },
      locations: {
        repoRoot: afterRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({ catalogue: catalogue.value.catalogue });

    assert(settings.outcome === "ok", "the plan's version 2 file loads");
    expect(settings.value.runSettings).toEqual(RUN_SETTINGS);
  });

  it.each(AVAILABLE_CHECKS)(
    "offers as available check $name of a listed symptom that is listed nowhere",
    ({ position, name, engines }) => {
      const installRoot = path.resolve({ path: INSTALL_ROOT });
      assert(installRoot.outcome === "ok", "the install root resolves");
      const afterRoot = path.resolve({ path: AFTER_ROOT });
      assert(afterRoot.outcome === "ok", "the version 2 root resolves");
      const writtenAfter = writeSettingsFile({
        root: afterRoot.value,
        name: "hone.config.json",
        text: VERSION_TWO_SETTINGS_TEXT,
      });
      assert(writtenAfter.outcome === "ok");
      const catalogue = readBoundCatalogue({
        readAdditions: readVersionOneAdditions,
        ruleSet: TOOL_RULE_SET,
        inheritedRecordKinds: [],
        directory,
        fileText,
        path,
        ruleSetRoot: installRoot.value,
        installRoot: installRoot.value,
      });
      assert(catalogue.outcome === "ok", "this repository's catalogue reads");
      assert(catalogue.value.held === "catalogue", "this repository holds a catalogue");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const stages = createVersionTwoStages({
        settingsFile: settingsFile.value,
        ports: {
          fileText,
          path,
          modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
          namedEngine: RUNNER_ENGINES.namedEngine,
          ...UNREAD_GIT_PORTS,
          directory,
          recordsSourceOf: vi.fn<RecordsSourceOf>(),
          recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
          settingsSourcesOf: createSettingsSourcesFactory({
            readAdditions: readVersionOneAdditions,
          }),
        },
        locations: {
          repoRoot: afterRoot.value,
          installRoot: installRoot.value,
          moduleExtension: ".ts",
        },
      });

      const settings = stages.settings({ catalogue: catalogue.value.catalogue });

      assert(settings.outcome === "ok", "the plan's version 2 file loads");
      const available = settings.value.available[position];
      assert.isDefined(available);
      const check = settings.value.content.check(available);

      assert(check.outcome === "ok");
      expect(available.name).toBe(name);
      expect(check.value.engines).toEqual(engines);
    },
  );

  it("requires every record's why-chain in version 2, where version 1 left it optional", () => {
    const installRoot = path.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok", "the install root resolves");
    const beforeRoot = path.resolve({ path: BEFORE_ROOT });
    assert(beforeRoot.outcome === "ok", "the version 1 root resolves");
    const written = writeSettingsFile({
      root: beforeRoot.value,
      name: "disciplines.json",
      text: VERSION_ONE_SELECTION_TEXT,
    });
    assert(written.outcome === "ok");
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const reading = createDiskSelectionRepository({
      repoRoot: beforeRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText,
      path,
      selectionFile: selectionFile.value,
    }).read();
    const whyChainless = readDocumentFields({
      schema: statedAuthorisedLocationWireSchema,
      document: {
        answers: "claimed-type#unlisted-cast-site",
        file: "src/authorised.ts",
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
      },
    });

    assert(reading.outcome === "ok", "the plan's version 1 file loads");
    expect(reading.value.fileExceptionWhyChains).toBe("optional");
    expect(whyChainless).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["whyChain"], refusal: { kind: "missing" } }],
    });
  });
});
