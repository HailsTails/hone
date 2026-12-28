import { assert, describe, expect, it, vi } from "vitest";

import type {
  CatalogueAdditions,
  ReadCatalogueAdditions,
} from "../../../application/ports/catalogue-additions.ts";
import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createBoundCatalogueReader, readBoundCatalogue } from "./bound-catalogue.ts";

const INSTALL_ROOT = "/install";

const TEAM_ROOT = "/repo/team-rules";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const NO_ADDITIONS: CatalogueAdditions = {
  formatsOfToday: {},
  namedChecks: [],
  reviewOnlyChecks: [],
  findFormRepeats: () => [],
  findFaults: vi.fn<CatalogueAdditions["findFaults"]>().mockReturnValue([]),
};

const readNoAdditions = vi
  .fn<ReadCatalogueAdditions>()
  .mockReturnValue({ outcome: "ok", value: NO_ADDITIONS });

const MAKES_A_NEW_VALUE_PAGE_TEXT = "# Makes a new value from what it has\n";

const MAKES_A_NEW_VALUE_FACTS_TEXT =
  '{ "standing": "accepted", "owes": [{ "principle": "no-hidden-effects" }] }';

const NO_HIDDEN_EFFECTS_PAGE_TEXT = "# No hidden effects\n";

const NO_HIDDEN_EFFECTS_FACTS_TEXT = "{}";

const INHERITED_RECORD_KINDS: readonly RecordKind[] = [
  {
    name: "authorised-location",
    title: "Authorised location",
    phrase: "an authorised location",
    todaysFormat: "authorised-location",
  },
  { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
];

const REBINDING_PAGE_TEXT = "# Rebinding\n";

const REBINDING_FACTS_TEXT =
  '{ "group": "Effects and state", "seen": "A `let` assigned again.", "mayIndicate": [{ "case": "makes-a-new-value-from-what-it-has", "points": [{ "principle": "no-hidden-effects" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }';

const PARAMETER_REASSIGNMENT_PAGE_TEXT = "# parameter-reassignment\n";

const PARAMETER_REASSIGNMENT_FACTS_TEXT = "{}";

const CATALOGUE_LISTINGS = [
  [
    { name: "cases", kind: "directory" },
    { name: "principles", kind: "directory" },
    { name: "typescript", kind: "directory" },
  ],
  [
    { name: "makes-a-new-value-from-what-it-has.md", kind: "file" },
    { name: "makes-a-new-value-from-what-it-has.json", kind: "file" },
  ],
  [
    { name: "no-hidden-effects.md", kind: "file" },
    { name: "no-hidden-effects.json", kind: "file" },
  ],
  [{ name: "symptoms", kind: "directory" }],
  [
    { name: "rebinding", kind: "directory" },
    { name: "rebinding.md", kind: "file" },
    { name: "rebinding.json", kind: "file" },
  ],
  [
    { name: "parameter-reassignment.md", kind: "file" },
    { name: "parameter-reassignment.json", kind: "file" },
  ],
] as const satisfies readonly DirectoryEntry[][];

const createCatalogueRead = () =>
  vi
    .fn<FileTextPort["read"]>()
    .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_PAGE_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_FACTS_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_PAGE_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_FACTS_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: REBINDING_PAGE_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_PAGE_TEXT })
    .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_FACTS_TEXT });

describe("readBoundCatalogue", () => {
  it("fails as a malformed catalogue, naming its rules folder, when no piece runs a check", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: createCatalogueRead(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[0] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[1] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[2] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[3] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[4] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[5] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: INHERITED_RECORD_KINDS,
      readAdditions: readNoAdditions,
    });

    assert(boundCatalogue.outcome === "failed");
    expect(boundCatalogue.error).toEqual({
      kind: "file-malformed",
      path: "/install/rules",
      detail: {
        kind: "checks-unrun",
        checks: ["rebinding#parameter-reassignment"],
      },
    });
  });

  it("reports an unreadable piece at its own file when the catalogue names its check", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const piece =
      "/install/src/infrastructure/engines/walker/rebinding/parameter-reassignment/piece.json";
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: createCatalogueRead().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: piece, detail: "EACCES" },
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[0] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[1] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[2] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[3] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[4] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[5] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: INHERITED_RECORD_KINDS,
      readAdditions: readNoAdditions,
    });

    assert(boundCatalogue.outcome === "failed");
    expect(boundCatalogue.error).toEqual({
      kind: "file-unreadable",
      path: piece,
      detail: "rebinding#parameter-reassignment: EACCES",
    });
  });

  it("holds the catalogue with each check bound to the engines whose pieces run it", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: createCatalogueRead().mockReturnValue({
        outcome: "ok",
        value: '{ "version": 2, "anchor": { "kind": "file" }, "settings": { "module": "a.ts" } }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[0] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[1] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[2] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[3] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[4] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[5] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: INHERITED_RECORD_KINDS,
      readAdditions: readNoAdditions,
    });

    assert(boundCatalogue.outcome === "ok");
    assert(boundCatalogue.value.held === "catalogue");
    expect(boundCatalogue.value.catalogue.checks).toEqual([
      {
        name: "parameter-reassignment",
        symptom: { ruleSet: "hone", name: "rebinding" },
        page: "/install/rules/typescript/symptoms/rebinding/parameter-reassignment.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }, { name: "eslint" }, { name: "oxlint" }, { name: "review" }],
      },
    ]);
  });

  it("reports an unreadable catalogue in the team's own rules folder", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(teamRoot.outcome === "ok");
    const rules = createAbsoluteRoot("/repo/team-rules/rules");
    assert(rules.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "directory-unreadable",
          path: rules.value,
          detail: "EACCES",
        },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: teamRoot.value,
      ruleSet: { name: team.value },
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
      readAdditions: readNoAdditions,
    });

    expect(boundCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/team-rules/rules",
        detail: "EACCES",
      },
    });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/team-rules/rules" });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("holds no catalogue when a team's rule set holds neither content nor pieces", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(teamRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>(),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const catalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: teamRoot.value,
      ruleSet: { name: team.value },
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
      readAdditions: readNoAdditions,
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/team-rules/rules" });
    expect(directory.list).not.toHaveBeenCalled();
  });
});

describe("createBoundCatalogueReader", () => {
  it("reads through the directory and the additions it was built with", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamRoot = createAbsoluteRoot(TEAM_ROOT);
    assert(teamRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const readAdditions = vi
      .fn<ReadCatalogueAdditions>()
      .mockReturnValueOnce({ outcome: "ok", value: NO_ADDITIONS });

    const readCatalogue = createBoundCatalogueReader({ directory, readAdditions });

    const catalogue = readCatalogue({
      fileText,
      path: PATH,
      ruleSetRoot: teamRoot.value,
      ruleSet: { name: team.value },
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(readAdditions).toHaveBeenCalledOnce();
    expect(directory.list).toHaveBeenCalledWith({ path: "/repo/team-rules/rules" });
  });
});
