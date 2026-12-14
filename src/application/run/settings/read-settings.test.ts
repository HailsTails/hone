import { assert, describe, expect, it, vi } from "vitest";

import type {
  Case,
  Check,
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
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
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

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LAYERING_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-13"),
  clause: clauseIdOf("layering"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    {
      clause: LOOPS_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        ],
      },
    },
    {
      clause: LAYERING_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
  ],
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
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

const ACME = { name: ruleSetNameOf("acme") };

const TEAM_LOOP_KEYWORD: Symptom = { ...LOOP_KEYWORD, ruleSet: ACME };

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

const formatGiving = (
  file: Result<VersionTwoSettingsFile, SettingsFileFault>,
): Pick<SettingsFileFormat, "fileOf"> => ({
  fileOf: vi.fn<SettingsFileFormat["fileOf"]>().mockReturnValue(file),
});

const SETTINGS_FORMAT = formatGiving({ outcome: "ok", value: SETTINGS_FILE });

const createSettingsSources = (request: {
  readonly installRoot: AbsolutePath;
  readonly document: unknown;
}): SettingsSources => ({
  settingsFile: vi
    .fn<SettingsSources["settingsFile"]>()
    .mockReturnValue({ outcome: "ok", value: { path: SETTINGS_PATH, document: request.document } }),
  ruleSetRoot: vi
    .fn<SettingsSources["ruleSetRoot"]>()
    .mockReturnValue({ outcome: "ok", value: request.installRoot }),
  catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
    outcome: "ok",
    value: { held: "catalogue", catalogue: SETTINGS_CATALOGUE },
  }),
});

describe("readNamedSettings and the settings document", () => {
  it("gives the check choices, binding, edition, reporting settings, ESLint projection kind and target from the document", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });

    const settingsRead = readNamedSettings({
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      readPiece: () => ({ outcome: "ok", value: loopsPiece }),
    });

    expect(settingsRead).toEqual<{ readonly outcome: "ok"; readonly value: NamedSettingsReading }>({
      outcome: "ok",
      value: {
        available: [],
        selection: {
          selected: [
            {
              address: LOOPS_ADDRESS,
              check: LOOP_KEYWORD_LOOPS,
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
              check: LOOP_KEYWORD_TEST_BODY,
              choice: { state: "not-adopted" },
            },
            {
              address: { ruleSet: TOOL_RULE_SET, check: "rebinding#test-body" },
              check: REBINDING_TEST_BODY,
              choice: { state: "not-adopted" },
            },
          ],
          notRun: [],
          excluded: [],
          eslintConfigRoots: [],
        },
        runSettings: { reportOutput: "full", assessment: { forfeiture: "elsewhere" } },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "ts",
        target: "origin/main",
        conventions: DEFAULT_CONVENTIONS,
        notes: [],
      },
    });
  });

  it("reads the settings file's document through the settings format", () => {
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
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
    });

    expect(vi.mocked(settingsFormat.fileOf).mock.calls).toEqual([[{ document: DOCUMENT }]]);
  });

  it("asks for each selected named piece at its rule-set root", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const sources = createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT });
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
                  folders: [repoPathOf("src/domain")],
                  reaches: [],
                },
              ],
              testFiles: {
                suffixes: ["spec"],
                folders: ["__tests__"],
                integrationSuffixes: ["integration"],
              },
            },
            declared: ["generated", "layers", "testFiles"],
          },
        },
      }),
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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

  it("refuses a selected check that reads layers when none are declared, naming the check and the key", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });

    const settingsRead = readNamedSettings({
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const settingsFormat = formatGiving({
      outcome: "failed",
      error: { kind: "layers-object-form" },
    });

    const read = readNamedSettings({
      settingsFormat,
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      readPiece: vi.fn<CheckPieceSource>(),
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "upgrade-needed", path: SETTINGS_PATH, outdated: "layers-object-form" },
    });
  });

  it("refuses a check the catalogue does not hold, in the new words", () => {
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
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const settingsRead = readNamedSettings({
      settingsFormat: SETTINGS_FORMAT,
      sources: createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const sources = createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT });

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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const acme = { name: ruleSetNameOf("acme") };
    const teamLoop: Symptom = { ...LOOP_KEYWORD, ruleSet: acme, name: "team-loop" };
    const address: ListedAddress = { ruleSet: acme, check: "team-loop#loops" };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
        outcome: "ok",
        value: {
          held: "catalogue",
          catalogue: {
            ...SETTINGS_CATALOGUE,
            symptoms: [teamLoop],
            clauses: [],
            checks: [
              {
                name: "loops",
                symptom: { ruleSet: acme, name: "team-loop" },
                page: "team-loop/loops.md",
                engines: [WALKER],
                forms: [],
                findingSpecifics: [],
              },
            ],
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
      readPiece: vi.fn<CheckPieceSource>().mockReturnValue({
        outcome: "ok",
        value: loopsPiece,
      }),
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
    const acme = { name: ruleSetNameOf("acme") };
    const teamCatalogue: SymptomCatalogue = {
      ...SETTINGS_CATALOGUE,
      symptoms: [
        {
          ...LOOP_KEYWORD,
          ruleSet: acme,
          name: "team-loop",
          sourceFile: "/repo/team-rules/rules/typescript/symptoms/team-loop.md",
        },
      ],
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
      clauses: [],
      checks: [
        {
          ...LOOP_KEYWORD_LOOPS,
          symptom: { ruleSet: acme, name: "team-loop" },
          page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
        },
      ],
    };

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
              symptom: { ruleSet: acme, name: "team-loop" },
              page: "/repo/team-rules/rules/typescript/symptoms/team-loop/loops.md",
            },
          ],
        },
      },
    ])("keeps the $entry location supplied by the catalogue", ({ catalogue }) => {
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
        ...createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
        catalogue: vi.fn<SettingsSources["catalogue"]>().mockReturnValue({
          outcome: "ok",
          value: { held: "catalogue", catalogue: teamCatalogue },
        }),
      };
      const settingsFormat = formatGiving({
        outcome: "ok",
        value: {
          ...SETTINGS_FILE,
          ruleSets: [
            { name: acme.name, location: { location: "folder", path: repoPathOf("team-rules") } },
          ],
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamLoopsCheck = {
      name: "team-loops",
      symptom: { ruleSet: ACME, name: "loop-keyword" },
      page: "loop-keyword/team-loops.md",
      engines: [WALKER],
      forms: [],
      findingSpecifics: [],
    };
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
    const acmeLoops: ListedAddress = { ruleSet: ACME, check: "loop-keyword#team-loops" };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      catalogue: vi
        .fn<SettingsSources["catalogue"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: SETTINGS_CATALOGUE },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            held: "catalogue",
            catalogue: {
              ...SETTINGS_CATALOGUE,
              symptoms: [TEAM_LOOP_KEYWORD],
              clauses: [],
              checks: [teamLoopsCheck],
            },
          },
        }),
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: ACME.name, location: { location: "repo-root" } }],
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
            { address: acmeLoops, binding: { address: "loop-keyword#team-loops", ruleSet: ACME } },
          ],
        },
      },
    });
  });

  it("refuses a team check whose address is also one of Hone's checks, naming both rule sets", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const acmeLoops: ListedAddress = { ruleSet: ACME, check: "loop-keyword#loops" };
    const acmeLoopsCheck = {
      name: "loops",
      symptom: { ruleSet: ACME, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [WALKER],
      forms: [],
      findingSpecifics: [],
    };
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
      catalogue: vi
        .fn<SettingsSources["catalogue"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: SETTINGS_CATALOGUE },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            held: "catalogue",
            catalogue: {
              ...SETTINGS_CATALOGUE,
              symptoms: [TEAM_LOOP_KEYWORD],
              clauses: [],
              checks: [acmeLoopsCheck],
            },
          },
        }),
    };
    const settingsFormat = formatGiving({
      outcome: "ok",
      value: {
        ...SETTINGS_FILE,
        ruleSets: [{ name: ACME.name, location: { location: "repo-root" } }],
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const address: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#new-loop-check" };
    const catalogue: SymptomCatalogue = {
      ...SETTINGS_CATALOGUE,
      checks: [
        {
          name: "new-loop-check",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
          page: "loop-keyword/new-loop-check.md",
          engines: [{ name: "walker" }],
          forms: [],
          findingSpecifics: [],
        },
      ],
    };
    const sources = {
      ...createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT }),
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loopsPiece = createLoopsPiece({ first: firstEdition.value, second: secondEdition.value });
    const source = createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT });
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
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const loopsPiece = createLoopsPiece({ first, second });
    const sources = createSettingsSources({ installRoot: installRoot.value, document: DOCUMENT });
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
    const teamPrinciple: Principle = { ...NO_HIDDEN_EFFECTS, ruleSet: ACME };
    const teamRule: Rule = {
      ruleSet: ACME,
      name: "doer-or-orchestrator",
      title: "Doer or orchestrator",
      principle: teamPrinciple,
      standing: "accepted",
    };
    const teamCase: Case = {
      ruleSet: ACME,
      name: "keeps-state",
      title: "Keeps state",
      standing: "accepted",
      owes: [{ kind: "rule", rule: teamRule }],
    };
    const settings: NamedSettingsReading = {
      externalCatalogues: [
        {
          ruleSet: ACME,
          catalogue: {
            ...SETTINGS_CATALOGUE,
            principles: [teamPrinciple],
            rules: [teamRule],
            cases: [teamCase],
            symptoms: [],
            checks: [],
          },
        },
      ],
      available: [],
      selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
      runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "mjs",
      target: undefined,
      conventions: DEFAULT_CONVENTIONS,
      notes: [],
    };

    const catalogue = mapSettingsToCatalogue({ catalogue: SETTINGS_CATALOGUE, settings });

    expect(catalogue).toEqual({
      ...SETTINGS_CATALOGUE,
      principles: [NO_HIDDEN_EFFECTS, teamPrinciple],
      rules: [teamRule],
      cases: [teamCase],
    });
  });
});
