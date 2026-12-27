import { assert, describe, expect, it, vi } from "vitest";

import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Principle,
  Recipe,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { Result } from "../../../domain/result.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { createTeamRuleSet, TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { DEFAULT_CONVENTIONS, type Conventions } from "../../../domain/settings/conventions.ts";
import type { ListedAddress } from "../../../domain/settings/listed-address.ts";
import type { SettingsFileFault } from "../../../domain/settings/settings-file.ts";
import type {
  CheckPieceSource,
  CheckPiece,
  SettingsSources,
} from "../../ports/settings-sources.ts";
import type {
  SettingsFileFormat,
  VersionTwoSettingsFile,
} from "../../ports/settings/settings-file-format.ts";
import { readNamedSettings } from "./read-settings.ts";

const INSTALL_ROOT = "/install";

const SETTINGS_PATH = "/repo/hone.config.json";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: [{ name: "a-for-loop", fix: "Write out each case the loop would visit." }],
  findingSpecifics: [],
} satisfies Check;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: [
    {
      name: "a-let",
      fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
    },
  ],
  findingSpecifics: [],
} satisfies Check;

const createSettingsFixtures = () => {
  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION, DEBT],
    symptoms: [LOOP_KEYWORD, REBINDING],
    reviewOnlyChecks: [],
    checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
    namedBans: [],
  };

  return { settingsCatalogue };
};

const createLoopsPiece = ({
  first,
  second,
}: {
  readonly first: Edition;
  readonly second: Edition;
}): CheckPiece => ({
  exceptions: "allowed",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settings: { keywords: ["for", "while"] },
  declarations: {},
  editions: { declared: [first, second], default: first, latest: second },
  forms: {},
  conventions: [],
});

const LOOPS_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settings: { keywords: ["for", "while"] },
  forms: {},
  settingValues: {},
};

const WALKER_RUN = { state: "run", engine: "walker" } as const;

const DOCUMENT = { version: 2 };

const LOOPS_ADDRESS: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" };

const SETTINGS_FILE = {
  exclude: [],
  ruleSets: [],
  checks: [
    { address: LOOPS_ADDRESS, state: { state: "run", engine: "walker" } },
    {
      address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" },
      state: { state: "not-adopted" },
    },
    {
      address: { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" },
      state: { state: "not-adopted" },
    },
  ],
  checkSettings: [{ address: LOOPS_ADDRESS, values: { edition: "2" } }],
  forfeiture: "elsewhere",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  eslintProjectionKind: "ts",
  target: "origin/main",
  conventions: { conventions: DEFAULT_CONVENTIONS, declared: [] },
} as const satisfies VersionTwoSettingsFile;

const TEAM_LOOPS_CHECK = {
  name: "loops",
  page: "team-loop/loops.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "symptom">;

const formatGiving = (
  file: Result<VersionTwoSettingsFile, SettingsFileFault>,
): Pick<SettingsFileFormat, "fileOf"> => ({
  fileOf: vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue(file),
});

const SETTINGS_FORMAT = formatGiving({ outcome: "ok", value: SETTINGS_FILE });

const createSettingsSources = (request: {
  readonly installRoot: AbsolutePath;
  readonly settingsCatalogue: SymptomCatalogue;
}): SettingsSources => ({
  settingsFile: vi
    .fn<SettingsSources["settingsFile"]>()
    .mockReturnValue({ outcome: "ok", value: { path: SETTINGS_PATH, document: DOCUMENT } }),
  ruleSetRoot: vi
    .fn<SettingsSources["ruleSetRoot"]>()
    .mockReturnValue({ outcome: "ok", value: request.installRoot }),
  catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
    outcome: "ok",
    value: { held: "catalogue", catalogue: request.settingsCatalogue },
  }),
});

const createTeamSources = (request: {
  readonly installRoot: AbsolutePath;
  readonly settingsCatalogue: SymptomCatalogue;
  readonly acme: TeamRuleSet;
  readonly check: Pick<Check, "name" | "page">;
}): SettingsSources => ({
  ...createSettingsSources(request),
  catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValueOnce({
    outcome: "ok",
    value: {
      held: "catalogue",
      catalogue: {
        ...request.settingsCatalogue,
        symptoms: [{ ...LOOP_KEYWORD, ruleSet: request.acme }],
        reviewOnlyChecks: [],
        checks: [
          {
            ...TEAM_LOOPS_CHECK,
            ...request.check,
            symptom: { ruleSet: request.acme, name: "loop-keyword" },
          },
        ],
      },
    },
  }),
});

describe("readNamedSettings and the settings document", () => {
  it("gives the selected checks with their binding and edition from the document", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    expect(settingsRead.value.selection.selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: {},
          edition: second.value,
        },
      },
    ]);
  });

  it("gives as available the address of a check the document lists nowhere, when it lists another of its symptom", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: { ...SETTINGS_FILE, checks: [{ address: LOOPS_ADDRESS, state: WALKER_RUN }] },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");
    expect(settingsRead.value.available).toEqual([
      { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    ]);
  });

  it("gives the checks the document leaves not adopted, not run or excluded", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    const { notAdopted, notRun, excluded, eslintConfigRoots } = settingsRead.value.selection;

    expect({ notAdopted, notRun, excluded, eslintConfigRoots }).toEqual({
      notAdopted: [
        {
          address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" },
          choice: { state: "not-adopted" },
        },
        {
          address: { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" },
          choice: { state: "not-adopted" },
        },
      ],
      notRun: [],
      excluded: [],
      eslintConfigRoots: [],
    });
  });

  it("gives the reporting settings, ESLint projection kind and target from the document", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    const { runSettings, eslintConfigLookup, eslintProjectionKind, target, conventions, notes } =
      settingsRead.value;

    expect({
      runSettings,
      eslintConfigLookup,
      eslintProjectionKind,
      target,
      conventions,
      notes,
    }).toEqual({
      runSettings: { reportOutput: "full", assessment: { forfeiture: "elsewhere" } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "ts",
      target: "origin/main",
      conventions: DEFAULT_CONVENTIONS,
      notes: [],
    });
  });

  it("holds the catalogue it reads as the content the selected checks are looked up in", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");
    const { content } = settingsRead.value;
    const heldLoops = content.check({
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });

    expect({ heldLoops, checks: content.checks, symptoms: content.symptoms }).toEqual({
      heldLoops: { outcome: "ok", value: LOOP_KEYWORD_LOOPS },
      checks: settingsCatalogue.checks,
      symptoms: settingsCatalogue.symptoms,
    });
  });

  it("reads the settings file's document through the settings format", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const settingsFormat = formatGiving({ outcome: "ok", value: SETTINGS_FILE });

    readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    const fileOfCalls = vi.mocked(settingsFormat.fileOf).mock.calls;

    expect(fileOfCalls).toEqual([[{ document: DOCUMENT }]]);
  });

  it("asks for each selected named piece at its rule-set root", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const sources = createSettingsSources({ installRoot: installRoot.value, settingsCatalogue });
    const readPiece = vi.fn<CheckPieceSource>().mockReturnValue({
      outcome: "ok",
      value: loopsPiece,
    });

    readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources,
      readPiece,
    });

    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      ruleSetRoot: installRoot.value,
      names: { symptom: "loop-keyword", check: "loops" },
      engine: "walker",
    });
  });

  it("notes each declared convention no check reads yet, and not the test files the walker reads", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const conventions: Conventions = {
      generated: [{ files: ["src/generated/**"], outsideParty: "@graphql-codegen/cli" }],
      layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
      casing: [],
    };

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          conventions: { conventions, declared: ["generated", "layers", "testFiles"] },
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: piece }),
    });

    assert(settingsRead.outcome === "ok");
    const { conventions: read, notes } = settingsRead.value;

    expect({ conventions: read, notes }).toEqual({
      conventions,
      notes: [
        { kind: "declared-not-read", key: "generated" },
        { kind: "declared-not-read", key: "layers" },
      ],
    });
  });

  it("stops noting layers once a selected check reads them", () => {
    const fixtures = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          conventions: {
            conventions: {
              ...DEFAULT_CONVENTIONS,
              generated: [{ files: ["src/generated/**"], outsideParty: "@graphql-codegen/cli" }],
              layers: [
                { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
              ],
            },
            declared: ["generated", "layers"],
          },
        },
      }),
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: fixtures.settingsCatalogue,
      }),
      readPiece: () => ({ outcome: "ok", value: { ...loopsPiece, conventions: ["layers"] } }),
    });

    assert(settingsRead.outcome === "ok");
    const { selection, notes } = settingsRead.value;

    expect(selection.selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: {},
          edition: secondEdition.value,
          conventions: ["layers"],
        },
      },
    ]);
    expect(notes).toEqual([{ kind: "declared-not-read", key: "generated" }]);
  });

  it("binds a selected check with the scope its piece declares", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, scope: "production" },
      }),
    });

    assert(settingsRead.outcome === "ok");
    const { selected } = settingsRead.value.selection;

    expect(selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: {},
          edition: secondEdition.value,
          scope: "production",
        },
      },
    ]);
  });

  it("binds the file name check with the casing the file declares for each folder", () => {
    const fixtures = createSettingsFixtures();
    const symptom = { ruleSet: TOOL_RULE_SET, name: "name-off-its-casing" };
    const settingsCatalogue: SymptomCatalogue = {
      ...fixtures.settingsCatalogue,
      symptoms: [{ ...LOOP_KEYWORD, name: "name-off-its-casing" }],
      checks: [{ ...LOOP_KEYWORD_LOOPS, name: "filename-case", symptom }],
    };
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const address = { ruleSet: TOOL_RULE_SET, check: "name-off-its-casing#filename-case" } as const;
    const paths = { web: "web" };
    assert(areRepoPaths(paths));
    const casing = [
      { folders: ["."], files: ["snake_case"] },
      { folders: [paths.web], files: ["camelCase"] },
    ] as const;

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checks: [{ address, state: { state: "run", engine: "eslint" } }],
          checkSettings: [],
          conventions: { conventions: { ...DEFAULT_CONVENTIONS, casing }, declared: ["casing"] },
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({
        outcome: "ok",
        value: createLoopsPiece({ first: edition.value, second: edition.value }),
      }),
    });

    assert(settingsRead.outcome === "ok");
    const [selected] = settingsRead.value.selection.selected;
    assert.isDefined(selected);
    const { binding } = selected;

    expect(binding).toEqual({
      ...LOOPS_BINDING,
      address: "name-off-its-casing#filename-case",
      engine: "eslint",
      edition: "1",
      checkOptions: { kind: "piece" },
      folderOptions: [
        { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
        { folder: "web", checkOptions: { kind: "filename-case", casings: ["camelCase"] } },
      ],
    });
  });

  it("binds a selected check with the need for types its piece declares", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, typeNeed: "needs-types" },
      }),
    });

    assert(settingsRead.outcome === "ok");
    const { selected } = settingsRead.value.selection;

    expect(selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: {},
          edition: secondEdition.value,
          typeNeed: "needs-types",
        },
      },
    ]);
  });

  it("binds a selected check with the specific editions its piece declares", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, findingSpecificsFrom: { "target-type": secondEdition.value } },
      }),
    });

    assert(settingsRead.outcome === "ok");
    const { selected } = settingsRead.value.selection;

    expect(selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: {},
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
        },
      },
    ]);
  });

  it("refuses a selected check that reads layers when none are declared, naming the check and the key", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, conventions: [{ key: "layers", from: firstEdition.value }] },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "convention-undeclared", address: "loop-keyword#loops", key: "layers" },
    });
  });

  it("refuses a file its wire refuses, naming the file", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "failed",
        error: {
          kind: "malformed",
          faults: [{ kind: "layer-named-twice", layer: "domain" }],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: SETTINGS_PATH,
        detail: {
          kind: "settings-file",
          faults: [{ kind: "layer-named-twice", layer: "domain" }],
        },
      },
    });
  });

  it("asks for the upgrade when the file holds layers in their earlier object form", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const settingsFormat = formatGiving({
      outcome: "failed",
      error: { kind: "layers-object-form" },
    });

    const read = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>(),
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "upgrade-needed", path: SETTINGS_PATH, outdated: "layers-object-form" },
    });
  });

  it("refuses a check the catalogue does not hold, in the new words", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checks: [
            {
              address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#nowhere" },
              state: { state: "run", engine: "walker" },
            },
          ],
          checkSettings: [],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "unknown-check", address: "loop-keyword#nowhere" },
    });
  });

  it("refuses a listed check whose name the catalogue misspells before reading its piece", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const readPiece = vi.fn<CheckPieceSource>();

    const settingsRead = readNamedSettings({
      catalogue: {
        ...settingsCatalogue,
        checks: [{ ...LOOP_KEYWORD_LOOPS, name: "Loops" }],
      },
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checks: [
            { address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#Loops" }, state: WALKER_RUN },
          ],
          checkSettings: [],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece,
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "unknown-check", address: "loop-keyword#Loops" },
    });
  });

  it("refuses an edition the piece does not declare, naming the check it was given on", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checkSettings: [{ address: LOOPS_ADDRESS, values: { edition: "3" } }],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: SETTINGS_PATH,
        detail: {
          kind: "check-setting-refused",
          check: "loop-keyword#loops",
          refusal: { kind: "edition-undeclared", declared: ["1", "2"] },
        },
      },
    });
  });

  it("binds a selected check with the patterns its settings give, compiled once", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checkSettings: [
            { address: LOOPS_ADDRESS, values: { trackerPatterns: ["^\\(OPS-\\d+\\)$"] } },
          ],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: {
          ...loopsPiece,
          declarations: {
            trackerPatterns: {
              declared: { kind: "pattern-list", default: [] },
              default: { kind: "pattern-list", value: [] },
            },
          },
        },
      }),
    });

    assert(settingsRead.outcome === "ok");
    const { selected } = settingsRead.value.selection;

    expect(selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
          settings: { keywords: ["for", "while"] },
          forms: {},
          settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/] } },
          edition: firstEdition.value,
        },
      },
    ]);
  });

  it("refuses a pattern that does not compile, naming the settings file before any engine starts", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          checkSettings: [{ address: LOOPS_ADDRESS, values: { trackerPatterns: ["("] } }],
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: {
          ...loopsPiece,
          declarations: {
            trackerPatterns: {
              declared: { kind: "pattern-list", default: [] },
              default: { kind: "pattern-list", value: [] },
            },
          },
        },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: SETTINGS_PATH,
        detail: {
          kind: "check-setting-refused",
          check: "loop-keyword#loops",
          refusal: {
            kind: "not-a-pattern",
            setting: "trackerPatterns",
            entry: "(",
            engine: { kind: "parser-text", parser: "regular-expression", text: expect.any(String) },
          },
        },
      },
    });
  });

  it("passes on the failure of a piece it cannot read", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "failed",
        error: { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
    });
  });
});

describe("readNamedSettings", () => {
  it("reads no catalogue for Hone's own rule set, whose installed catalogue it is given", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const sources = createSettingsSources({ installRoot: installRoot.value, settingsCatalogue });

    readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(sources.catalogue).not.toHaveBeenCalled();
  });

  it("binds a team's selected check to the team's rule set", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const teamLoop: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const address: ListedAddress = { ruleSet: acme, check: "team-loop#loops" };
    const sources = createSettingsSources({
      installRoot: installRoot.value,
      settingsCatalogue: {
        ...settingsCatalogue,
        symptoms: [teamLoop],
        checks: [{ ...TEAM_LOOPS_CHECK, symptom: teamLoop }],
      },
    });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [{ address, state: { state: "run", engine: "walker" } }],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    expect(settingsRead.value.selection.selected).toEqual([
      {
        address,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "team-loop#loops",
          ruleSet: acme,
          edition: firstEdition.value,
        },
      },
    ]);
  });

  it("holds the installed catalogue's named bans, and its symptoms and checks first, when the file lists only a team's check", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const installed: SymptomCatalogue = {
      ...settingsCatalogue,
      reviewOnlyChecks: ["loop-keyword#reading-order"],
      namedBans: [{ outsideDependency: "Lodash" }],
    };
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const teamLoop: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const teamCheck: Check = { ...TEAM_LOOPS_CHECK, symptom: teamLoop };
    const teamCatalogue: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [teamLoop],
      reviewOnlyChecks: [],
      checks: [teamCheck],
      namedBans: [{ outsideDependency: "Moment" }],
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [{ address: { ruleSet: acme, check: "team-loop#loops" }, state: WALKER_RUN }],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({
      catalogue: installed,
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: teamCatalogue,
      }),
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    const { symptoms, checks, namedBans } = settingsRead.value.content;
    expect({ symptoms, checks, namedBans }).toEqual({
      symptoms: [...installed.symptoms, teamLoop],
      checks: [...installed.checks, teamCheck],
      namedBans: installed.namedBans,
    });
  });

  it.each([
    {
      entry: "recipe",
      extend: (acme: TeamRuleSet) => {
        const recipe: Recipe = {
          ruleSet: acme,
          name: "team-iteration",
          sourceFile: "/repo/team-rules/rules/typescript/recipes/team-iteration.md",
          title: "Team iteration",
          standing: "accepted",
          reason: { text: "It reads flat.", standing: "accepted" },
        };
        return { catalogue: { recipes: [recipe] }, entry: recipe };
      },
      find: (content: RuleContent, acme: TeamRuleSet): Result<object, object> =>
        content.recipe({ ruleSet: acme, name: "team-iteration" }),
    },
    {
      entry: "symptom",
      extend: (acme: TeamRuleSet) => {
        const symptom: Symptom = {
          ...LOOP_KEYWORD,
          ruleSet: acme,
          name: "team-loop",
          sourceFile: "/repo/team-rules/rules/typescript/symptoms/team-loop.md",
        };
        return { catalogue: { symptoms: [symptom] }, entry: symptom };
      },
      find: (content: RuleContent, acme: TeamRuleSet): Result<object, object> =>
        content.symptom({ ruleSet: acme, name: "team-loop" }),
    },
    {
      entry: "check",
      extend: (acme: TeamRuleSet, loopsCheck: Check) => {
        const check: Check = {
          ...loopsCheck,
          symptom: { ruleSet: acme, name: "team-loop" },
          page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
        };
        return { catalogue: { checks: [check] }, entry: check };
      },
      find: (content: RuleContent, acme: TeamRuleSet): Result<object, object> =>
        content.check({ name: "loops", symptom: { ruleSet: acme, name: "team-loop" } }),
    },
  ])("keeps the $entry location supplied by the catalogue", ({ extend, find }) => {
    const fixtures = createSettingsFixtures();
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const teamSymptom: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const { catalogue: extended, entry } = extend(acme, LOOP_KEYWORD_LOOPS);
    const teamCatalogue: SymptomCatalogue = {
      ...fixtures.settingsCatalogue,
      symptoms: [teamSymptom],
      reviewOnlyChecks: [],
      checks: [{ ...LOOP_KEYWORD_LOOPS, symptom: teamSymptom }],
      ...extended,
    };

    const read = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: teamCatalogue,
      }),
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          ruleSets: [{ name: acme.name, location: { location: "folder", path: teamRules.value } }],
          checks: [
            {
              address: { ruleSet: acme, check: "team-loop#loops" },
              state: { state: "run", engine: "walker" },
            },
          ],
          checkSettings: [],
        },
      }),
      readPiece: () => ({
        outcome: "ok",
        value: createLoopsPiece({ first: firstEdition.value, second: secondEdition.value }),
      }),
    });

    assert(read.outcome === "ok");
    const found = find(read.value.content, acme);

    expect(found).toEqual({ outcome: "ok", value: entry });
  });

  it("binds a team's check under a symptom that shares its name with one of Hone's, beside Hone's own", () => {
    const fixtures = createSettingsFixtures();
    const { settingsCatalogue } = fixtures;
    const root = createAbsoluteRoot(INSTALL_ROOT);
    assert(root.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const acmeLoops: ListedAddress = { ruleSet: acme, check: "loop-keyword#team-loops" };
    const check = { name: "team-loops", page: "loop-keyword/team-loops.md" };
    const sources = createTeamSources({ installRoot: root.value, settingsCatalogue, acme, check });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [SETTINGS_FILE.checks[0], { address: acmeLoops, state: WALKER_RUN }],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      sources,
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: piece }),
    });
    assert(settingsRead.outcome === "ok");

    const honeBinding = { ...LOOPS_BINDING, edition: firstEdition.value };

    expect(settingsRead.value.selection.selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: piece.editions,
        binding: honeBinding,
      },
      {
        address: acmeLoops,
        exceptions: "allowed",
        editions: piece.editions,
        binding: { ...honeBinding, address: "loop-keyword#team-loops", ruleSet: acme },
      },
    ]);
  });

  it("refuses a team check whose address is also one of Hone's checks, naming both rule sets", () => {
    const { settingsCatalogue } = createSettingsFixtures();
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const acmeLoops: ListedAddress = { ruleSet: acme, check: "loop-keyword#loops" };
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: first.value, second: second.value });
    const sources = createTeamSources({
      installRoot: installRoot.value,
      settingsCatalogue,
      acme,
      check: { name: "loops", page: "loop-keyword/loops.md" },
    });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [
          { address: LOOPS_ADDRESS, state: { state: "run", engine: "walker" } },
          { address: acmeLoops, state: { state: "run", engine: "walker" } },
        ],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "acme"],
      },
    });
  });

  it("resolves an opt-in check the catalogue gained", () => {
    const fixtures = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const address: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#new-loop-check" };
    const newLoopCheck: Check = {
      ...TEAM_LOOPS_CHECK,
      name: "new-loop-check",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/new-loop-check.md",
    };
    const grown: SymptomCatalogue = { ...fixtures.settingsCatalogue, checks: [newLoopCheck] };
    const sources = createSettingsSources({
      installRoot: installRoot.value,
      settingsCatalogue: grown,
    });
    const readPiece = vi.fn<CheckPieceSource>().mockReturnValue({ outcome: "ok", value: piece });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [{ address, state: { state: "run", engine: "walker" } }],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({
      catalogue: grown,
      sources,
      readPiece,
      settingsFormat,
    });

    assert(settingsRead.outcome === "ok");

    expect(settingsRead.value.selection.selected).toEqual([
      {
        address,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "loop-keyword#new-loop-check",
          edition: firstEdition.value,
        },
      },
    ]);
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "loop-keyword", check: "new-loop-check" },
      ruleSetRoot: installRoot.value,
      engine: "walker",
    });
  });

  it("loads the selected check's piece when it shares that piece with a sibling", () => {
    const fixtures = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const readPiece = vi.fn<CheckPieceSource>().mockReturnValue({
      outcome: "ok",
      value: {
        ...piece,
        pieceRoot: "/install/pieces/test-body",
        forms: { "a-let": "rebinding#test-body" },
      },
    });
    const rebinding: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" };
    const loop: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [
          { address: rebinding, state: WALKER_RUN },
          { address: loop, state: { state: "not-run" } },
        ],
        checkSettings: [{ address: rebinding, values: { edition: "2" } }],
      },
    });

    const reading = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: fixtures.settingsCatalogue,
      }),
      readPiece,
      settingsFormat,
    });
    assert(reading.outcome === "ok");

    expect(reading.value.selection.selected).toEqual([
      {
        address: rebinding,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "rebinding#test-body",
          pieceRoot: "/install/pieces/test-body",
          forms: { "a-let": "rebinding#test-body" },
          edition: secondEdition.value,
        },
      },
    ]);
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "rebinding", check: "test-body" },
      ruleSetRoot: installRoot.value,
      engine: "walker",
    });
  });

  it("keeps a sibling off when it shares the selected check's piece", () => {
    const fixtures = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const rebinding: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" };
    const loop: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [
          { address: rebinding, state: WALKER_RUN },
          { address: loop, state: { state: "not-run" } },
        ],
        checkSettings: [{ address: rebinding, values: { edition: "2" } }],
      },
    });

    const reading = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: fixtures.settingsCatalogue,
      }),
      readPiece: () => ({ outcome: "ok", value: piece }),
      settingsFormat,
    });
    assert(reading.outcome === "ok");

    const { notRun, notAdopted } = reading.value.selection;

    expect(notRun).toEqual([{ address: loop, choice: { state: "not-run" } }]);
    expect(notAdopted).toEqual([]);
  });

  it("gives a selected check the forfeiture its override names, and a check with no override none", () => {
    const fixtures = createSettingsFixtures();
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const piece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const testBody: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [
          { address: LOOPS_ADDRESS, state: WALKER_RUN },
          { address: testBody, state: WALKER_RUN },
        ],
        forfeitureOverrides: [{ address: LOOPS_ADDRESS, forfeiture: "no-new-findings" }],
      },
    });

    const reading = readNamedSettings({
      catalogue: fixtures.settingsCatalogue,
      sources: createSettingsSources({
        installRoot: installRoot.value,
        settingsCatalogue: fixtures.settingsCatalogue,
      }),
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: piece }),
    });

    assert(reading.outcome === "ok");
    expect(reading.value.selection.selected).toStrictEqual([
      {
        address: LOOPS_ADDRESS,
        exceptions: "allowed",
        editions: piece.editions,
        forfeiture: "no-new-findings",
        binding: { ...LOOPS_BINDING, edition: secondEdition.value },
      },
      {
        address: testBody,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "loop-keyword#test-body",
          edition: firstEdition.value,
        },
      },
    ]);
  });
});
