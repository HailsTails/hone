import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  CheckAddress,
  Engine,
  Principle,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress, TeamRuleSet } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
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
import {
  listRuleSetCatalogues,
  mapSettingsToCatalogue,
  type NamedSettingsReading,
  readNamedSettings,
} from "./read-settings.ts";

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
});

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

const NEW_LOOP_CHECK: Check = {
  name: "new-loop-check",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/new-loop-check.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const LOOPS_CHECK_ADDRESS: CheckAddress = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
};

const READ_RUN_SETTINGS = {
  runSettings: { reportOutput: "full", assessment: { forfeiture: "elsewhere" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "ts",
  target: "origin/main",
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
} as const;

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

const createTeamLoopCatalogue = (request: {
  readonly acme: TeamRuleSet;
  readonly settingsCatalogue: SymptomCatalogue;
  readonly check: Check;
}): SymptomCatalogue => ({
  ...request.settingsCatalogue,
  symptoms: [{ ...LOOP_KEYWORD, ruleSet: request.acme }],
  clauses: [],
  checks: [request.check],
});

const createTeamCatalogue = (request: {
  readonly acme: TeamRuleSet;
  readonly settingsCatalogue: SymptomCatalogue;
  readonly loopKeywordLoops: Check;
}): SymptomCatalogue => ({
  ...request.settingsCatalogue,
  symptoms: [
    {
      ...LOOP_KEYWORD,
      ruleSet: request.acme,
      name: "team-loop",
      sourceFile: "/repo/team-rules/rules/typescript/symptoms/team-loop.md",
    },
  ],
  recipes: [
    {
      ruleSet: request.acme,
      name: "team-iteration",
      sourceFile: "/repo/team-rules/rules/typescript/recipes/team-iteration.md",
      title: "Team iteration",
      standing: "accepted",
      reason: { text: "It reads flat.", standing: "accepted" },
    },
  ],
  clauses: [],
  checks: [
    {
      ...request.loopKeywordLoops,
      symptom: { ruleSet: request.acme, name: "team-loop" },
      page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
    },
  ],
});

describe("readNamedSettings and the settings document", () => {
  it("gives the check choices, binding, edition, reporting settings, ESLint projection kind and target from the document", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { loopKeywordLoops, loopKeywordTestBody, rebindingTestBody, settingsCatalogue } =
      createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

    const settingsRead = readNamedSettings({
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");
    const withoutContent = { ...settingsRead.value, content: undefined };

    expect(withoutContent).toEqual({
      available: [],
      selection: {
        selected: [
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
        ],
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
      },
      ...READ_RUN_SETTINGS,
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
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(settingsRead.outcome === "ok");
    const heldLoops = settingsRead.value.content.check(LOOPS_CHECK_ADDRESS);

    expect(heldLoops).toEqual({ outcome: "ok", value: loopKeywordLoops });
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

    readNamedSettings({ settingsFormat: SETTINGS_FORMAT, sources, readPiece });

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
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      settingsFormat: formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          conventions: {
            conventions: {
              generated: [{ files: ["src/generated/**"], outsideParty: "@graphql-codegen/cli" }],
              layers: [
                {
                  name: "domain",
                  role: "domain",
                  folders: [domainFolder.value],
                  reaches: [],
                },
              ],
              testFiles: {
                suffixes: ["spec"],
                folders: ["__tests__"],
                integrationSuffixes: ["integration"],
              },
              fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
            },
            declared: ["generated", "layers", "testFiles"],
          },
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        conventions: {
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        },
        notes: [
          { kind: "declared-not-read", key: "generated" },
          { kind: "declared-not-read", key: "layers" },
        ],
      },
    });
  });

  it("stops noting layers once a selected check reads them", () => {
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
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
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
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, conventions: ["layers"] },
      }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        selection: { selected: [{ binding: { conventions: ["layers"] } }] },
        notes: [{ kind: "declared-not-read", key: "generated" }],
      },
    });
  });

  it("binds a selected check with the scope its piece declares", () => {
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
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, scope: "production" },
      }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: { selection: { selected: [{ binding: { scope: "production" } }] } },
    });
  });

  it("binds a selected check with the specific editions its piece declares", () => {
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
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: { ...loopsPiece, findingSpecificsFrom: { "target-type": secondEdition.value } },
      }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        selection: { selected: [{ binding: { findingSpecificsFrom: { "target-type": "2" } } }] },
      },
    });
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
  it("asks for each catalogue with the rule set it is read for", () => {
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
      settingsFormat: SETTINGS_FORMAT,
      sources,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(sources.catalogue).toHaveBeenCalledExactlyOnceWith({
      ruleSetRoot: installRoot.value,
      ruleSet: TOOL_RULE_SET,
    });
  });

  it("binds a team's selected check to the team's rule set", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const teamLoop: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const address: ListedAddress = { ruleSet: acme, check: "team-loop#loops" };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
        outcome: "ok",
        value: {
          held: "catalogue",
          catalogue: {
            ...settingsCatalogue,
            symptoms: [teamLoop],
            clauses: [],
            checks: [{ ...TEAM_LOOPS_CHECK, symptom: { ruleSet: acme, name: "team-loop" } }],
          },
        },
      }),
    };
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
      sources,
      settingsFormat,
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({ outcome: "ok", value: loopsPiece }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [{ address, binding: { address: "team-loop#loops", ruleSet: acme } }],
        },
      },
    });
  });

  describe("a catalogue loaded from the team's folder", () => {
    it.each([
      {
        entry: "recipe",
        catalogue: {
          recipes: [{ sourceFile: "/repo/team-rules/rules/typescript/recipes/team-iteration.md" }],
        },
      },
      {
        entry: "symptom",
        catalogue: {
          symptoms: [{ sourceFile: "/repo/team-rules/rules/typescript/symptoms/team-loop.md" }],
        },
      },
      {
        entry: "check",
        catalogue: {
          checks: [
            {
              symptom: { ruleSet: { name: "acme" }, name: "team-loop" },
              page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
            },
          ],
        },
      },
    ])("keeps the $entry location supplied by the catalogue", ({ catalogue }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const { loopKeywordLoops, settingsCatalogue } = createSettingsFixtures({
        loops,
        testBody,
        layering,
      });
      const acmeName = createRuleSetName("acme");
      assert(acmeName.outcome === "ok");
      const acme = { name: acmeName.value };
      const teamCatalogue = createTeamCatalogue({
        acme,
        settingsCatalogue,
        loopKeywordLoops: loopKeywordLoops,
      });
      const teamRules = createRepoPath("team-rules");
      assert(teamRules.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL_ROOT);
      assert(installRoot.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const loopsPiece = createLoopsPiece({
        first: firstEdition.value,
        second: secondEdition.value,
      });
      const sources = {
        ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
        catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
          outcome: "ok",
          value: { held: "catalogue", catalogue: teamCatalogue },
        }),
      };
      const settingsFormat = formatGiving({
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
      });

      const read = readNamedSettings({
        sources,
        settingsFormat,
        readPiece: vi.fn<CheckPieceSource>().mockReturnValue({ outcome: "ok", value: loopsPiece }),
      });

      assert(read.outcome === "ok");

      expect(read.value.externalCatalogues).toMatchObject([{ ruleSet: acme, catalogue }]);
    });
  });

  it("binds a team's check under a symptom that shares its name with one of Hone's, beside Hone's own", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamLoopsCheck = {
      ...TEAM_LOOPS_CHECK,
      name: "team-loops",
      symptom: { ruleSet: acme, name: "loop-keyword" },
      page: "loop-keyword/team-loops.md",
    };
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: editions.value[0], second: editions.value[1] });
    const acmeLoops: ListedAddress = { ruleSet: acme, check: "loop-keyword#team-loops" };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      catalogue: vi
        .fn<SettingsSources["catalogue"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: settingsCatalogue },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            held: "catalogue",
            catalogue: createTeamLoopCatalogue({ acme, settingsCatalogue, check: teamLoopsCheck }),
          },
        }),
    };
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
      sources,
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [
            { address: LOOPS_ADDRESS, binding: { address: "loop-keyword#loops", ruleSet: "hone" } },
            { address: acmeLoops, binding: { address: "loop-keyword#team-loops", ruleSet: acme } },
          ],
        },
      },
    });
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
    const acmeLoopsCheck = {
      ...TEAM_LOOPS_CHECK,
      symptom: { ruleSet: acme, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
    };
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      catalogue: vi
        .fn<SettingsSources["catalogue"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: settingsCatalogue },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            held: "catalogue",
            catalogue: createTeamLoopCatalogue({ acme, settingsCatalogue, check: acmeLoopsCheck }),
          },
        }),
    };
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
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const address: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#new-loop-check" };
    const catalogue: SymptomCatalogue = { ...settingsCatalogue, checks: [NEW_LOOP_CHECK] };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, settingsCatalogue }),
      catalogue: vi
        .fn<SettingsSources["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: { held: "catalogue", catalogue } }),
    };
    const readPiece = vi
      .fn<CheckPieceSource>()
      .mockReturnValue({ outcome: "ok", value: loopsPiece });
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [{ address, state: { state: "run", engine: "walker" } }],
        checkSettings: [],
      },
    });

    const settingsRead = readNamedSettings({ sources, readPiece, settingsFormat });

    expect(settingsRead).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [
            {
              address,
              binding: {
                address: "loop-keyword#new-loop-check",
                engine: "walker",
                edition: firstEdition.value,
              },
            },
          ],
        },
      },
    });
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "loop-keyword", check: "new-loop-check" },
      ruleSetRoot: installRoot.value,
      mechanism: "walker",
    });
  });

  it("loads the selected check's piece and keeps a sibling off even when both share a legacy clause", () => {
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
    const source = createSettingsSources({ installRoot: installRoot.value, settingsCatalogue });
    const readPiece = vi.fn<CheckPieceSource>().mockReturnValue({
      outcome: "ok",
      value: {
        ...loopsPiece,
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
          { address: rebinding, state: { state: "run", engine: "walker" } },
          { address: loop, state: { state: "not-run" } },
        ],
        checkSettings: [{ address: rebinding, values: { edition: "2" } }],
      },
    });

    const reading = readNamedSettings({ sources: source, readPiece, settingsFormat });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        selection: {
          selected: [
            {
              address: rebinding,
              binding: {
                address: "rebinding#test-body",
                forms: { "a-let": "rebinding#test-body" },
                edition: secondEdition.value,
              },
            },
          ],
          notRun: [{ address: loop }],
          notAdopted: [],
        },
      },
    });
    expect(readPiece).toHaveBeenCalledExactlyOnceWith({
      names: { symptom: "rebinding", check: "test-body" },
      ruleSetRoot: installRoot.value,
      mechanism: "walker",
    });
  });

  it("gives a selected check the forfeiture its override names, and a check with no override none", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loopsClause, testBodyClause, layeringClause] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({
      loops: loopsClause,
      testBody: testBodyClause,
      layering: layeringClause,
    });
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
    const sources = createSettingsSources({ installRoot: installRoot.value, settingsCatalogue });
    const testBody: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#test-body" };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        checks: [
          { address: LOOPS_ADDRESS, state: { state: "run", engine: "walker" } },
          { address: testBody, state: { state: "run", engine: "walker" } },
        ],
        forfeitureOverrides: [{ address: LOOPS_ADDRESS, forfeiture: "no-new-findings" }],
      },
    });

    const reading = readNamedSettings({
      sources,
      settingsFormat,
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    assert(reading.outcome === "ok");
    const [loops, unpinned] = reading.value.selection.selected;
    expect(loops).toMatchObject({ address: LOOPS_ADDRESS, forfeiture: "no-new-findings" });
    expect(unpinned).toMatchObject({ address: testBody });
    expect(unpinned).not.toHaveProperty("forfeiture");
  });
});

describe("mapSettingsToCatalogue", () => {
  it("adds each team rule set's own principles, rules and cases after Hone's", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const { settingsCatalogue } = createSettingsFixtures({ loops, testBody, layering });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamPrinciple: Principle = { ...NO_HIDDEN_EFFECTS, ruleSet: acme };
    const teamRule: Rule = {
      ruleSet: acme,
      name: "doer-or-orchestrator",
      title: "Doer or orchestrator",
      principle: teamPrinciple,
      standing: "accepted",
    };
    const teamCase: Case = {
      ruleSet: acme,
      name: "keeps-state",
      title: "Keeps state",
      standing: "accepted",
      owes: [{ kind: "rule", rule: teamRule }],
    };
    const externalCatalogues = [
      {
        ruleSet: acme,
        catalogue: {
          ...settingsCatalogue,
          principles: [teamPrinciple],
          rules: [teamRule],
          cases: [teamCase],
          symptoms: [],
          checks: [],
        },
      },
    ];
    const settings: NamedSettingsReading = {
      externalCatalogues,
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: settingsCatalogue },
          ...externalCatalogues,
        ],
      }),
      available: [],
      selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
      runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "mjs",
      target: undefined,
      conventions: DEFAULT_CONVENTIONS,
      notes: [],
    };

    const catalogue = mapSettingsToCatalogue({ catalogue: settingsCatalogue, settings });

    expect(catalogue).toEqual({
      ...settingsCatalogue,
      principles: [NO_HIDDEN_EFFECTS, teamPrinciple],
      rules: [teamRule],
      cases: [teamCase],
    });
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
