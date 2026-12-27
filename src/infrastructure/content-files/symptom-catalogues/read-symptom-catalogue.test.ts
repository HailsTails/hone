import { assert, describe, expect, it, vi } from "vitest";

import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type {
  Case,
  CatalogueContent,
  Principle,
  Symptom,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { ruleSetNameSchema } from "../../hone-config-file/identifiers.ts";
import { createPathPort } from "../../node/path-port.ts";
import { absolutePathSchema } from "../absolute-path.ts";
import { createSymptomCatalogueRepository } from "./read-symptom-catalogue.ts";

const INSTALL_ROOT = "/install";

const TEAM_ROOT = "/repo/team-rules";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install" });

const NAMES_TEXT =
  '{ "version": 1, "clauses": [{ "clause": "CD-44#parameter-reassignment", "sight": { "kind": "one-symptom", "symptom": "rebinding" }, "checks": ["rebinding#parameter-reassignment"], "anchor": { "kind": "file" } }], "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" } }';

const MAKES_A_NEW_VALUE_PAGE_TEXT = "# Makes a new value from what it has\n";

const MAKES_A_NEW_VALUE_FACTS_TEXT =
  '{ "standing": "accepted", "owes": [{ "principle": "no-hidden-effects" }] }';

const NO_HIDDEN_EFFECTS_PAGE_TEXT = "# No hidden effects\n";

const NO_HIDDEN_EFFECTS_FACTS_TEXT = "{}";

const AUTHORISED_LOCATION_PAGE_TEXT = "# Authorised location\n";

const AUTHORISED_LOCATION_FACTS_TEXT = '{ "phrase": "an authorised location" }';

const DEBT_PAGE_TEXT = "# Debt\n";

const DEBT_FACTS_TEXT = '{ "phrase": "debt" }';

const REBINDING_PAGE_TEXT = "# Rebinding\n";

const REBINDING_FACTS_TEXT =
  '{ "group": "Effects and state", "seen": "A `let` assigned again.", "mayIndicate": [{ "case": "makes-a-new-value-from-what-it-has", "points": [{ "principle": "no-hidden-effects" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }';

const PARAMETER_REASSIGNMENT_PAGE_TEXT = "# parameter-reassignment\n";

const PARAMETER_REASSIGNMENT_FACTS_TEXT = "{}";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const MAKES_A_NEW_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "makes-a-new-value-from-what-it-has",
  title: "Makes a new value from what it has",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
};

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "A `let` assigned again.",
  mayIndicate: [
    { case: MAKES_A_NEW_VALUE, points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }] },
  ],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const INSTALLED_NO_HIDDEN_EFFECTS: Principle = {
  ...NO_HIDDEN_EFFECTS,
  sourceFile: "/install/rules/principles/no-hidden-effects.md",
};

const INSTALLED_MAKES_A_NEW_VALUE: Case = {
  ...MAKES_A_NEW_VALUE,
  sourceFile: "/install/rules/cases/makes-a-new-value-from-what-it-has.md",
};

const INSTALLED_REBINDING: Symptom = {
  ...REBINDING,
  sourceFile: "/install/rules/typescript/symptoms/rebinding.md",
};

const SYMPTOMS_FOLDER_LISTING: readonly DirectoryEntry[] = [
  { name: "symptoms", kind: "directory" },
];

const PARAMETER_REASSIGNMENT_ENTRIES: readonly DirectoryEntry[] = [
  { name: "parameter-reassignment.md", kind: "file" },
  { name: "parameter-reassignment.json", kind: "file" },
];

const PIECE_WITHOUT_FORMS_TEXT = '{"version":2,"anchor":{"kind":"file"},"settings":{}}';

const createItemFolderPorts = (): {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
} => {
  const fileText: FileTextPort = {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PIECE_WITHOUT_FORMS_TEXT }),
    write: vi.fn<FileTextPort["write"]>(),
  };

  const directory: DirectoryPort = {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "cases", kind: "directory" },
          { name: "principles", kind: "directory" },
          { name: "record-kinds", kind: "directory" },
          { name: "typescript", kind: "directory" },
        ],
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "makes-a-new-value-from-what-it-has.md", kind: "file" },
          { name: "makes-a-new-value-from-what-it-has.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "no-hidden-effects.md", kind: "file" },
          { name: "no-hidden-effects.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "authorised-location.md", kind: "file" },
          { name: "authorised-location.json", kind: "file" },
          { name: "debt.md", kind: "file" },
          { name: "debt.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_LISTING })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "rebinding", kind: "directory" },
          { name: "rebinding.md", kind: "file" },
          { name: "rebinding.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_ENTRIES }),
    create: vi.fn<DirectoryPort["create"]>(),
  };

  return { fileText, directory };
};

const PIECE_FORMS_NAMES_TEXT =
  '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["rebinding#test-body"], "anchor": { "kind": "file" } }], "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" } }';

const TEST_BODY_PIECE_TEXT =
  '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"}}}';

const TEST_BODY_PAGE_TEXT = "# test-body\n";

const TEST_BODY_FACTS_TEXT = '{ "fixes": { "a-let": "Keep the expected values fixed." } }';

const RULES_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "cases", kind: "directory" },
  { name: "principles", kind: "directory" },
  { name: "record-kinds", kind: "directory" },
  { name: "typescript", kind: "directory" },
];

const CASES_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "makes-a-new-value-from-what-it-has.md", kind: "file" },
  { name: "makes-a-new-value-from-what-it-has.json", kind: "file" },
];

const PRINCIPLES_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "no-hidden-effects.md", kind: "file" },
  { name: "no-hidden-effects.json", kind: "file" },
];

const RECORD_KINDS_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "authorised-location.md", kind: "file" },
  { name: "authorised-location.json", kind: "file" },
  { name: "debt.md", kind: "file" },
  { name: "debt.json", kind: "file" },
];

const TEST_BODY_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "test-body.md", kind: "file" },
  { name: "test-body.json", kind: "file" },
];

const SYMPTOMS_FOLDER_ENTRIES: readonly DirectoryEntry[] = [
  { name: "rebinding", kind: "directory" },
  { name: "rebinding.md", kind: "file" },
  { name: "rebinding.json", kind: "file" },
];

const createPieceFormsPorts = (): {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
} => {
  const fileText: FileTextPort = {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: PIECE_FORMS_NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_PIECE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_PIECE_TEXT }),
    write: vi.fn<FileTextPort["write"]>(),
  };
  const directory: DirectoryPort = {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: RULES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: CASES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: PRINCIPLES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: RECORD_KINDS_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_LISTING })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: TEST_BODY_FOLDER_ENTRIES }),
    create: vi.fn<DirectoryPort["create"]>(),
  };

  return { fileText, directory };
};

const createTeamClausePorts = (): {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
} => {
  const fileText: FileTextPort = {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "team/TM-1#reassigned", "sight": { "kind": "one-symptom", "symptom": "rebinding" }, "checks": ["rebinding#reassigned"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PIECE_WITHOUT_FORMS_TEXT }),
    write: vi.fn<FileTextPort["write"]>(),
  };
  const directory: DirectoryPort = {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "cases", kind: "directory" },
          { name: "principles", kind: "directory" },
          { name: "typescript", kind: "directory" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: CASES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: PRINCIPLES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_LISTING })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_ENTRIES })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "reassigned.md", kind: "file" },
          { name: "reassigned.json", kind: "file" },
        ],
      }),
    create: vi.fn<DirectoryPort["create"]>(),
  };

  return { fileText, directory };
};

describe("createSymptomCatalogueRepository", () => {
  it("reads the items under the rule set's rules folder, with the record formats the version 1 names supply", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createItemFolderPorts();

    const held = createSymptomCatalogueRepository({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    }).read();

    expect(held).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        content: {
          principles: [INSTALLED_NO_HIDDEN_EFFECTS],
          rules: [],
          cases: [INSTALLED_MAKES_A_NEW_VALUE],
          recipes: [],
          recordKinds: [AUTHORISED_LOCATION, DEBT],
          symptoms: [INSTALLED_REBINDING],
          reviewOnlyChecks: [],
          checks: [
            {
              name: "parameter-reassignment",
              symptom: { ruleSet: "hone", name: "rebinding" },
              page: "/install/rules/typescript/symptoms/rebinding/parameter-reassignment.md",
              forms: [],
              findingSpecifics: [],
            },
          ],
          namedBans: [],
        },
      },
    });
  });

  it("reads the version 1 names first, lists the rules folder first, reads the last walker piece last and writes nothing", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createItemFolderPorts();

    createSymptomCatalogueRepository({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    }).read();

    expect(fileText.read).toHaveBeenNthCalledWith(1, {
      path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
    });
    expect(directory.list).toHaveBeenNthCalledWith(1, { path: "/install/rules" });
    expect(fileText.read).toHaveBeenLastCalledWith({
      path: "/install/src/infrastructure/engines/walker/rebinding/parameter-reassignment/piece.json",
    });
    expect(fileText.write).not.toHaveBeenCalled();
  });

  it("gives each check the forms its walker piece names it for", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createPieceFormsPorts();

    const held = createSymptomCatalogueRepository({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    }).read();

    expect(held).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        content: {
          principles: [INSTALLED_NO_HIDDEN_EFFECTS],
          rules: [],
          cases: [INSTALLED_MAKES_A_NEW_VALUE],
          recipes: [],
          recordKinds: [AUTHORISED_LOCATION, DEBT],
          symptoms: [INSTALLED_REBINDING],
          reviewOnlyChecks: [],
          checks: [
            {
              name: "test-body",
              symptom: { ruleSet: "hone", name: "rebinding" },
              page: "/install/rules/typescript/symptoms/rebinding/test-body.md",
              forms: [{ name: "a-let", fix: "Keep the expected values fixed." }],
              findingSpecifics: [],
            },
          ],
          namedBans: [],
        },
      },
    });
  });

  it("reads the walker piece of the check last", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createPieceFormsPorts();

    createSymptomCatalogueRepository({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    }).read();

    expect(fileText.read).toHaveBeenLastCalledWith({
      path: "/install/src/infrastructure/engines/walker/rebinding/test-body/piece.json",
    });
  });
});

const createTeamNoHiddenEffects = (request: { readonly team: TeamRuleSet }): Principle => ({
  ...NO_HIDDEN_EFFECTS,
  ruleSet: request.team,
});

const createTeamMakesANewValue = (request: { readonly team: TeamRuleSet }): Case => ({
  ...MAKES_A_NEW_VALUE,
  ruleSet: request.team,
  owes: [{ kind: "principle", principle: createTeamNoHiddenEffects({ team: request.team }) }],
});

const createContentNamedByTheTeam = (request: {
  readonly team: TeamRuleSet;
  readonly language: "sql" | "typescript";
  readonly reviewOnlyChecks: CatalogueContent["reviewOnlyChecks"];
  readonly checks: CatalogueContent["checks"];
}): CatalogueContent => ({
  principles: [
    {
      ...createTeamNoHiddenEffects({ team: request.team }),
      sourceFile: "/repo/team-rules/rules/principles/no-hidden-effects.md",
    },
  ],
  rules: [],
  cases: [
    {
      ...createTeamMakesANewValue({ team: request.team }),
      sourceFile: "/repo/team-rules/rules/cases/makes-a-new-value-from-what-it-has.md",
    },
  ],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [
    {
      ...REBINDING,
      ruleSet: request.team,
      mayIndicate: [
        {
          case: createTeamMakesANewValue({ team: request.team }),
          points: [
            { kind: "principle", principle: createTeamNoHiddenEffects({ team: request.team }) },
          ],
        },
      ],
      sourceFile: `/repo/team-rules/rules/${request.language}/symptoms/rebinding.md`,
    },
  ],
  reviewOnlyChecks: request.reviewOnlyChecks,
  checks: request.checks,
  namedBans: [],
});

const createTeamSqlPorts = (): {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
} => {
  const fileText: FileTextPort = {
    exists: vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValue("absent"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_FACTS_TEXT }),
    write: vi.fn<FileTextPort["write"]>(),
  };
  const directory: DirectoryPort = {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "cases", kind: "directory" },
          { name: "principles", kind: "directory" },
          { name: "sql", kind: "directory" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: CASES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: PRINCIPLES_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_LISTING })
      .mockReturnValueOnce({ outcome: "ok", value: SYMPTOMS_FOLDER_ENTRIES })
      .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_ENTRIES }),
    create: vi.fn<DirectoryPort["create"]>(),
  };

  return { fileText, directory };
};

const readTeamCatalogue = (request: {
  readonly team: TeamRuleSet;
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) =>
  createSymptomCatalogueRepository({
    ...request,
    path: PATH,
    ruleSet: request.team,
    inheritedRecordKinds: [AUTHORISED_LOCATION, DEBT],
  }).read();

describe("createSymptomCatalogueRepository over a team's rule set", () => {
  it("reads a symptom kept under a language folder other than typescript as the team's, naming its page by where it sits, with the record kinds it inherits as its own", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createTeamSqlPorts();

    const held = readTeamCatalogue({
      team: teamRuleSet,
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(held).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        content: createContentNamedByTheTeam({
          team: teamRuleSet,
          language: "sql",
          reviewOnlyChecks: [],
          checks: [
            {
              name: "parameter-reassignment",
              symptom: { ruleSet: teamRuleSet, name: "rebinding" },
              page: "/repo/team-rules/rules/sql/symptoms/rebinding/parameter-reassignment.md",
              forms: [],
              findingSpecifics: [],
            },
          ],
        }),
      },
    });
  });

  it("reads the symptom page from the team's language folder", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createTeamSqlPorts();

    readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(fileText.read).toHaveBeenNthCalledWith(5, {
      path: "/repo/team-rules/rules/sql/symptoms/rebinding.md",
    });
  });

  it("reads a check the team's own version 1 names answer a clause with, listing no check as review-only", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createTeamClausePorts();

    const read = readTeamCatalogue({
      team: teamRuleSet,
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        content: createContentNamedByTheTeam({
          team: teamRuleSet,
          language: "typescript",
          reviewOnlyChecks: [],
          checks: [
            {
              name: "reassigned",
              symptom: { ruleSet: teamRuleSet, name: "rebinding" },
              page: "/repo/team-rules/rules/typescript/symptoms/rebinding/reassigned.md",
              forms: [],
              findingSpecifics: [],
            },
          ],
        }),
      },
    });
  });

  it("reads the team's own version 1 names first", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createTeamClausePorts();

    readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(fileText.read).toHaveBeenNthCalledWith(1, {
      path: "/repo/team-rules/rules/version-one-names.json",
    });
  });

  it("reads the walker piece of a team's check from the team's engines folder", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createTeamClausePorts();

    readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(fileText.read).toHaveBeenLastCalledWith({
      path: "/repo/team-rules/engines/walker/rebinding/reassigned/piece.json",
    });
  });

  it("fails file-malformed at the team's version 1 names when they are malformed", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>(),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const read = readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/team-rules/rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });

  it("fails rule-set-not-upgraded naming the rule set when its rules folder still holds version 1 discipline files and no items", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "ACME-1", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "discipline.json", kind: "file" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "ACME-1", kind: "directory" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const held = readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(held).toEqual({
      outcome: "failed",
      error: { kind: "rule-set-not-upgraded", path: ruleSetRoot.value },
    });
    expect(fileText.exists).toHaveBeenLastCalledWith({
      path: "/repo/team-rules/rules/ACME-1/discipline.json",
    });
  });

  it("holds no catalogue when its rules folder holds neither items nor version 1 discipline files", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "drafts", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "notes.txt", kind: "file" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "drafts", kind: "directory" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const held = readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(held).toEqual({
      outcome: "ok",
      value: { held: "none" },
    });
    expect(fileText.exists).toHaveBeenLastCalledWith({
      path: "/repo/team-rules/rules/drafts/discipline.json",
    });
  });

  it("fails file-unreadable naming the rules folder when it cannot list it to look for version 1 discipline files", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const rulesFolder = createAbsoluteRoot("/repo/team-rules/rules");
    assert(rulesFolder.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [] })
        .mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: rulesFolder.value,
            detail: "EACCES",
          },
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const held = readTeamCatalogue({
      team: { name: team.value },
      fileText,
      directory,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(held).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/team-rules/rules", detail: "EACCES" },
    });
  });

  it("gives a team's check the forms its walker piece in the team's engines folder names it for", () => {
    const teamRuleSet: TeamRuleSet = { name: ruleSetNameSchema.parse("team") };
    const teamPiece = "/repo/team-rules/engines/walker/rebinding/reassigned/piece.json";
    const pieceText =
      '{"version":2,"anchor":{"kind":"file"},"settings":{},"forms":{"a-let":{"symptom":"rebinding","check":"reassigned"}}}';
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "team/TM-1#reassigned", "sight": "piece-forms", "checks": ["rebinding#reassigned"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      })
      .mockReturnValueOnce({ outcome: "ok", value: pieceText })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: "# reassigned\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "fixes": { "a-let": "Bind a new name." } }' })
      .mockReturnValueOnce({ outcome: "ok", value: pieceText });
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read,
      write: vi.fn<FileTextPort["write"]>(),
    };
    const { directory } = createTeamClausePorts();

    const held = readTeamCatalogue({
      team: teamRuleSet,
      fileText,
      directory,
      ruleSetRoot: absolutePathSchema.parse(TEAM_ROOT),
      installRoot: absolutePathSchema.parse(INSTALL_ROOT),
    });

    expect({ held, pieceReads: [read.mock.calls[1], read.mock.calls[10]] }).toEqual({
      pieceReads: [[{ path: teamPiece }], [{ path: teamPiece }]],
      held: {
        outcome: "ok",
        value: {
          held: "catalogue",
          content: createContentNamedByTheTeam({
            team: teamRuleSet,
            language: "typescript",
            reviewOnlyChecks: [],
            checks: [
              {
                name: "reassigned",
                symptom: { ruleSet: teamRuleSet, name: "rebinding" },
                page: "/repo/team-rules/rules/typescript/symptoms/rebinding/reassigned.md",
                forms: [{ name: "a-let", fix: "Bind a new name." }],
                findingSpecifics: [],
              },
            ],
          }),
        },
      },
    });
  });
});
