import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress, TeamRuleSet } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { createTeamRuleSet } from "../../../domain/rule-set/rule-set-facts.ts";
import { DEFAULT_CONVENTIONS, type Conventions } from "../../../domain/settings/conventions.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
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
import { listRuleSetCatalogues, readNamedSettings } from "./read-settings.ts";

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
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const createSettingsFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: request.loops };
  const loopKeywordTestBody: Check = { ...LOOP_KEYWORD_TEST_BODY, clause: request.testBody };
  const rebindingTestBody: Check = { ...REBINDING_TEST_BODY, clause: request.testBody };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION, DEBT],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      {
        clause: request.loops,
        sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      },
      {
        clause: request.testBody,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
            { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
          ],
        },
      },
      {
        clause: request.layering,
        sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
      },
    ],
    checks: [loopKeywordLoops, loopKeywordTestBody, rebindingTestBody],
    namedBans: [],
  };

  return { loopKeywordLoops, loopKeywordTestBody, rebindingTestBody, settingsCatalogue };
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
  pieceRoot: "/install/mechanisms/audit/CD-15",
  settings: { keywords: ["for", "while"] },
  declarations: {},
  editions: { declared: [first, second], default: first, latest: second },
  forms: {},
  conventions: [],
  vocabulary: [],
});

const LOOPS_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-15",
  settings: { keywords: ["for", "while"] },
  forms: {},
  checkSettings: {},
};

const WALKER_RUN = { state: "run", engine: "walker" } as const;

const DOCUMENT = { version: 2 };

const LOOPS_ADDRESS: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" };

const SETTINGS_FILE: VersionTwoSettingsFile = {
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
};

const TEAM_LOOPS_CHECK = {
  name: "loops",
  page: "team-loop/loops.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "symptom" | "clause">;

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
  terms: vi.fn<SettingsSources["terms"]>().mockReturnValue({ outcome: "ok", value: [] }),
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
        clauses: [],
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordLoops, settingsCatalogue } = createSettingsFixtures({
      loops,
      testBody,
      layering,
    });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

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
        check: loopKeywordLoops,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/mechanisms/audit/CD-15",
          settings: { keywords: ["for", "while"] },
          forms: {},
          checkSettings: {},
          edition: second,
        },
      },
    ]);
  });

  it("gives the checks the document leaves not adopted, not run or excluded, and the available ones", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordTestBody, rebindingTestBody, settingsCatalogue } = createSettingsFixtures({
      loops,
      testBody,
      layering,
    });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");

    const { available, selection } = settingsRead.value;
    const { notAdopted, notRun, excluded, eslintConfigRoots } = selection;

    expect({ available, notAdopted, notRun, excluded, eslintConfigRoots }).toEqual({
      available: [],
      notAdopted: [
        {
          address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" },
          check: loopKeywordTestBody,
          choice: { state: "not-adopted" },
        },
        {
          address: { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" },
          check: rebindingTestBody,
          choice: { state: "not-adopted" },
        },
      ],
      notRun: [],
      excluded: [],
      eslintConfigRoots: [],
    });
  });

  it("gives the reporting settings, ESLint projection kind and target from the document", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordLoops, settingsCatalogue } = createSettingsFixtures({
      loops,
      testBody,
      layering,
    });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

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

    expect({ heldLoops, catalogue: content.catalogue }).toEqual({
      heldLoops: { outcome: "ok", value: loopKeywordLoops },
      catalogue: settingsCatalogue,
    });
  });

  it("reads the settings file's document through the settings format", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
      mechanism: "walker",
    });
  });

  it("notes each declared convention no check reads yet, and not the test files the walker reads", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const domainFolder = repoPathOf("src/domain");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const conventions: Conventions = {
      generated: [{ files: ["src/generated/**"], outsideParty: "@graphql-codegen/cli" }],
      layers: [{ name: "domain", role: "domain", folders: [domainFolder], reaches: [] }],
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const domainFolder = repoPathOf("src/domain");
    const loopsPiece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });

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
              layers: [{ name: "domain", role: "domain", folders: [domainFolder], reaches: [] }],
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
        check: fixtures.loopKeywordLoops,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/mechanisms/audit/CD-15",
          settings: { keywords: ["for", "while"] },
          forms: {},
          checkSettings: {},
          edition: editions.value[1],
          conventions: ["layers"],
        },
      },
    ]);
    expect(notes).toEqual([{ kind: "declared-not-read", key: "generated" }]);
  });

  it("binds a selected check with the scope its piece declares", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordLoops, settingsCatalogue } = createSettingsFixtures({
      loops,
      testBody,
      layering,
    });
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
        check: loopKeywordLoops,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/mechanisms/audit/CD-15",
          settings: { keywords: ["for", "while"] },
          forms: {},
          checkSettings: {},
          edition: secondEdition.value,
          scope: "production",
        },
      },
    ]);
  });

  it("binds a selected check with the specific editions its piece declares", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordLoops, settingsCatalogue } = createSettingsFixtures({
      loops,
      testBody,
      layering,
    });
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
        check: loopKeywordLoops,
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/mechanisms/audit/CD-15",
          settings: { keywords: ["for", "while"] },
          forms: {},
          checkSettings: {},
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
        },
      },
    ]);
  });
  it("refuses a selected check that reads layers when none are declared, naming the check and the key", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
        value: { ...loopsPiece, conventions: ["layers"] },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "convention-undeclared", address: "loop-keyword#loops", key: "layers" },
    });
  });

  it("refuses a file its wire refuses, naming the file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
          detail:
            '✖ removed: "fileExceptionWhyChains"; every record shows its why-chain in version 2\n  → at fileExceptionWhyChains',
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
        detail:
          '✖ removed: "fileExceptionWhyChains"; every record shows its why-chain in version 2\n  → at fileExceptionWhyChains',
      },
    });
  });

  it("asks for the upgrade when the file holds layers in their earlier object form", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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

  it("refuses an edition the piece does not declare, naming the check it was given on", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
        detail: 'checkSettings for loop-keyword#loops: edition must be one of "1", "2"',
      },
    });
  });

  it("passes on the failure of a piece it cannot read", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "failed",
        error: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
    });
  });
});

describe("readNamedSettings", () => {
  it("reads no catalogue for Hone's own rule set, whose installed catalogue it is given", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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
        check: { ...TEAM_LOOPS_CHECK, symptom: teamLoop },
        exceptions: "allowed",
        editions: loopsPiece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "team-loop#loops",
          ruleSet: acme,
          edition: editions.value[0],
        },
      },
    ]);
    expect(sources.catalogue).toHaveBeenCalledExactlyOnceWith({
      ruleSetRoot: installRoot.value,
      ruleSet: acme,
    });
  });

  it("holds the installed catalogue's record kinds, clauses and named bans, and its symptoms first, when the file lists only a team's check", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installed: SymptomCatalogue = {
      ...settingsCatalogue,
      namedBans: [{ outsideDependency: "Lodash" }],
    };
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const teamLoop: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const teamCheck: Check = { ...TEAM_LOOPS_CHECK, symptom: teamLoop, clause: loops };
    const teamCatalogue: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [teamLoop],
      clauses: [],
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

    expect(settingsRead.value.content.catalogue).toEqual({
      ...installed,
      symptoms: [...installed.symptoms, teamLoop],
      checks: [...installed.checks, teamCheck],
    });
  });

  it.each([
    {
      entry: "recipe",
      extend: (acme: TeamRuleSet): Partial<SymptomCatalogue> => ({
        recipes: [
          {
            ruleSet: acme,
            name: "team-iteration",
            sourceFile: "/repo/team-rules/rules/typescript/recipes/team-iteration.md",
            title: "Team iteration",
            standing: "accepted",
            reason: { text: "It reads flat.", standing: "accepted" },
          },
        ],
      }),
    },
    {
      entry: "symptom",
      extend: (acme: TeamRuleSet): Partial<SymptomCatalogue> => ({
        symptoms: [
          {
            ...LOOP_KEYWORD,
            ruleSet: acme,
            name: "team-loop",
            sourceFile: "/repo/team-rules/rules/typescript/symptoms/team-loop.md",
          },
        ],
      }),
    },
    {
      entry: "check",
      extend: (acme: TeamRuleSet, loopsCheck: Check): Partial<SymptomCatalogue> => ({
        checks: [
          {
            ...loopsCheck,
            symptom: { ruleSet: acme, name: "team-loop" },
            page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
          },
        ],
      }),
    },
  ])("keeps the $entry location supplied by the catalogue", ({ extend }) => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const teamSymptom: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const teamCatalogue: SymptomCatalogue = {
      ...fixtures.settingsCatalogue,
      symptoms: [teamSymptom],
      clauses: [],
      checks: [{ ...fixtures.loopKeywordLoops, symptom: teamSymptom }],
      ...extend(acme, fixtures.loopKeywordLoops),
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
        value: createLoopsPiece({ first: editions.value[0], second: editions.value[1] }),
      }),
    });

    assert(read.outcome === "ok");

    expect(read.value.externalCatalogues).toEqual([{ ruleSet: acme, catalogue: teamCatalogue }]);
  });

  it("hands a check that reads the vocabulary the terms of its chain, read at each rule set's root", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValue({
      outcome: "ok",
      value: [{ name: "of", kind: "name-ending", word: "Of", notEndingIn: ["ProofOf"] }],
    });
    const sources: SettingsSources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      terms,
    };
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValue({ outcome: "ok", value: { ...piece, vocabulary: ["nameEndings"] } });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat: SETTINGS_FORMAT,
      readPiece,
    });

    assert(settingsRead.outcome === "ok");
    const [selected, ...others] = settingsRead.value.selection.selected;
    assert(selected !== undefined);
    expect(others).toEqual([]);
    expect({ vocabulary: selected.binding.vocabulary, askedAt: terms.mock.calls }).toEqual({
      vocabulary: { nameEndings: [{ word: "Of", notEndingIn: ["ProofOf"] }] },
      askedAt: [[{ ruleSetRoot: "/install" }]],
    });
  });

  it("reads Hone's terms, then the team's at the team's own root, when the file lists only the team's checks", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const check = TEAM_LOOPS_CHECK;
    const ruleSets = [{ name: acme.name, location: { location: "repo-root" } }] as const;
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const acmeRoot = createAbsoluteRoot("/repo/acme");
    assert(acmeRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValue({ outcome: "ok", value: [] });
    const ruleSetRoot = vi
      .fn<SettingsSources["ruleSetRoot"]>()
      .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
      .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
      .mockReturnValueOnce({ outcome: "ok", value: installRoot.value })
      .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value });
    const sources: SettingsSources = {
      ...createTeamSources({ installRoot: installRoot.value, settingsCatalogue, acme, check }),
      ruleSetRoot,
      terms,
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets,
        checks: [{ address: { ruleSet: acme, check: "loop-keyword#loops" }, state: WALKER_RUN }],
        checkSettings: [],
      },
    });
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValue({ outcome: "ok", value: { ...piece, vocabulary: ["nameEndings"] } });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece,
    });

    expect({ outcome: settingsRead.outcome, asked: terms.mock.calls }).toEqual({
      outcome: "ok",
      asked: [[{ ruleSetRoot: "/install" }], [{ ruleSetRoot: "/repo/acme" }]],
    });
    expect(ruleSetRoot).toHaveBeenNthCalledWith(3, { ruleSet: "hone", ruleSets });
    expect(ruleSetRoot).toHaveBeenNthCalledWith(4, { ruleSet: acme, ruleSets });
  });

  it("lets the team's term replace Hone's term of the same name", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const check = TEAM_LOOPS_CHECK;
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const over = { name: "over", kind: "name-ending", word: "Over" } as const;
    const terms = vi
      .fn<SettingsSources["terms"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ ...over, notEndingIn: ["CarriedOver"] }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ ...over, notEndingIn: ["MoveOver"] }] });
    const sources: SettingsSources = {
      ...createTeamSources({ installRoot: installRoot.value, settingsCatalogue, acme, check }),
      terms,
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [{ address: { ruleSet: acme, check: "loop-keyword#loops" }, state: WALKER_RUN }],
        checkSettings: [],
      },
    });
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValue({ outcome: "ok", value: { ...piece, vocabulary: ["nameEndings"] } });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece,
    });

    assert(settingsRead.outcome === "ok");
    const [selected, ...others] = settingsRead.value.selection.selected;
    assert(selected !== undefined);
    expect({ vocabulary: selected.binding.vocabulary, others }).toEqual({
      vocabulary: { nameEndings: [{ word: "Over", notEndingIn: ["MoveOver"] }] },
      others: [],
    });
  });

  it("passes on the failure of the team's root when it reads the team's terms", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const check = TEAM_LOOPS_CHECK;
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const acmeRoot = createAbsoluteRoot("/repo/acme");
    assert(acmeRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValue({ outcome: "ok", value: [] });
    const sources: SettingsSources = {
      ...createTeamSources({ installRoot: installRoot.value, settingsCatalogue, acme, check }),
      ruleSetRoot: vi
        .fn<SettingsSources["ruleSetRoot"]>()
        .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
        .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
        .mockReturnValueOnce({ outcome: "ok", value: installRoot.value })
        .mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "rule-set-invalid", path: "/repo/acme", detail: "is not a folder" },
        }),
      terms,
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: acme.name, location: { location: "repo-root" } }],
        checks: [{ address: { ruleSet: acme, check: "loop-keyword#loops" }, state: WALKER_RUN }],
        checkSettings: [],
      },
    });
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValue({ outcome: "ok", value: { ...piece, vocabulary: ["nameEndings"] } });

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece,
    });

    expect({ settingsRead, asked: terms.mock.calls }).toEqual({
      settingsRead: {
        outcome: "failed",
        error: { kind: "rule-set-invalid", path: "/repo/acme", detail: "is not a folder" },
      },
      asked: [[{ ruleSetRoot: "/install" }]],
    });
  });

  it("passes on the failure of a rule set's terms it cannot read, when a selected check reads them", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const loopsPiece = createLoopsPiece({ first: firstEdition, second: secondEdition });
    const sources: SettingsSources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      terms: vi.fn<SettingsSources["terms"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/install/rules/typescript/vocabulary/of.md",
          detail: "EACCES",
        },
      }),
    };

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat: SETTINGS_FORMAT,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, vocabulary: ["nameEndings"] },
      }),
    });

    expect(settingsRead).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/rules/typescript/vocabulary/of.md",
        detail: "EACCES",
      },
    });
  });

  it("reads the terms once when only one of the selected checks reads the vocabulary", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValue({
      outcome: "ok",
      value: [{ name: "of", kind: "name-ending", word: "Of" }],
    });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [
          { address: LOOPS_ADDRESS, state: WALKER_RUN },
          {
            address: { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" },
            state: WALKER_RUN,
          },
        ],
      },
    });
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValueOnce({ outcome: "ok", value: loopsPiece })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { ...loopsPiece, vocabulary: ["nameEndings"] },
      });
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      terms,
    };

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources,
      settingsFormat,
      readPiece,
    });

    assert(settingsRead.outcome === "ok");
    const [first, second, ...others] = settingsRead.value.selection.selected;
    assert(first !== undefined);
    assert(second !== undefined);
    expect({
      vocabularies: [first.binding.vocabulary, second.binding.vocabulary],
      others,
      asked: terms.mock.calls,
    }).toEqual({
      vocabularies: [undefined, { nameEndings: [{ word: "Of", notEndingIn: [] }] }],
      others: [],
      asked: [[{ ruleSetRoot: "/install" }]],
    });
  });

  it("reads no terms when no selected check reads the vocabulary", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const loopsPiece = createLoopsPiece({ first: firstEdition, second: secondEdition });
    const terms = vi.fn<SettingsSources["terms"]>();

    const settingsRead = readNamedSettings({
      catalogue: settingsCatalogue,
      sources: {
        ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
        terms,
      },
      settingsFormat: SETTINGS_FORMAT,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");
    const [selected, ...others] = settingsRead.value.selection.selected;
    assert(selected !== undefined);
    expect(others).toEqual([]);
    expect({ vocabulary: selected.binding.vocabulary, asked: terms.mock.calls }).toEqual({
      vocabulary: undefined,
      asked: [],
    });
  });

  it("binds a team's check under a symptom that shares its name with one of Hone's, beside Hone's own", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const { loopKeywordLoops, settingsCatalogue } = fixtures;
    const root = createAbsoluteRoot(INSTALL_ROOT);
    assert(root.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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

    const honeBinding = { ...LOOPS_BINDING, edition: editions.value[0] };

    expect(settingsRead.value.selection.selected).toEqual([
      {
        address: LOOPS_ADDRESS,
        check: loopKeywordLoops,
        exceptions: "allowed",
        editions: piece.editions,
        binding: honeBinding,
      },
      {
        address: acmeLoops,
        check: { ...TEAM_LOOPS_CHECK, ...check, symptom: { ruleSet: acme, name: "loop-keyword" } },
        exceptions: "allowed",
        editions: piece.editions,
        binding: { ...honeBinding, address: "loop-keyword#team-loops", ruleSet: acme },
      },
    ]);
  });
  it("refuses a team check whose address is also one of Hone's checks, naming both rule sets", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const acmeLoops: ListedAddress = { ruleSet: acme, check: "loop-keyword#loops" };
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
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

  it("resolves an opt-in check which has no version one clause", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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
        check: newLoopCheck,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "loop-keyword#new-loop-check",
          edition: editions.value[0],
        },
      },
    ]);
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "loop-keyword", check: "new-loop-check" },
      ruleSetRoot: installRoot.value,
      mechanism: "walker",
    });
  });

  it("loads the selected check's piece when it shares a legacy clause with a sibling", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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
        check: fixtures.rebindingTestBody,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "rebinding#test-body",
          pieceRoot: "/install/pieces/test-body",
          forms: { "a-let": "rebinding#test-body" },
          edition: editions.value[1],
        },
      },
    ]);
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "rebinding", check: "test-body" },
      ruleSetRoot: installRoot.value,
      mechanism: "walker",
    });
  });

  it("keeps a sibling off when it shares a legacy clause with the selected check", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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

    expect(notRun).toEqual([
      { address: loop, check: fixtures.loopKeywordTestBody, choice: { state: "not-run" } },
    ]);
    expect(notAdopted).toEqual([]);
  });
  it("gives a selected check the forfeiture its override names, and a check with no override none", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyClause, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody: testBodyClause, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const piece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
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
        check: fixtures.loopKeywordLoops,
        exceptions: "allowed",
        editions: piece.editions,
        forfeiture: "no-new-findings",
        binding: { ...LOOPS_BINDING, edition: editions.value[1] },
      },
      {
        address: testBody,
        check: fixtures.loopKeywordTestBody,
        exceptions: "allowed",
        editions: piece.editions,
        binding: {
          ...LOOPS_BINDING,
          address: "loop-keyword#test-body",
          edition: editions.value[0],
        },
      },
    ]);
  });
});

describe("listRuleSetCatalogues", () => {
  it("holds Hone's catalogue alone under Hone's rule set when no team rule set is in effect", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });

    const catalogues = listRuleSetCatalogues({ catalogue: settingsCatalogue, settings: {} });

    expect(catalogues).toStrictEqual([{ ruleSet: TOOL_RULE_SET, catalogue: settingsCatalogue }]);
  });

  it("holds each team rule set's catalogue under its own rule set, after Hone's, in the order they came", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const betaName = createRuleSetName("beta");
    assert(betaName.outcome === "ok");
    const acmeCatalogue = { ...settingsCatalogue, symptoms: [], checks: [] };
    const betaCatalogue = { ...settingsCatalogue, symptoms: [], checks: [], cases: [] };
    const settings = {
      externalCatalogues: [
        { ruleSet: { name: acmeName.value }, catalogue: acmeCatalogue },
        { ruleSet: { name: betaName.value }, catalogue: betaCatalogue },
      ],
    };

    const catalogues = listRuleSetCatalogues({ catalogue: settingsCatalogue, settings });

    expect(catalogues).toStrictEqual([
      { ruleSet: TOOL_RULE_SET, catalogue: settingsCatalogue },
      { ruleSet: { name: acmeName.value }, catalogue: acmeCatalogue },
      { ruleSet: { name: betaName.value }, catalogue: betaCatalogue },
    ]);
  });
});
