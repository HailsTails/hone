import { assert, describe, expect, it, vi } from "vitest";

import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createBoundCatalogueOf, readBoundCatalogue } from "./bound-catalogue.ts";

const INSTALL_ROOT = "/install";

const TEAM_ROOT = "/repo/team-rules";

const TEAM = { name: ruleSetNameOf("team") };

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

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

const CATALOGUE_LISTINGS: readonly DirectoryEntry[][] = [
  [
    { name: "cases", kind: "directory" },
    { name: "principles", kind: "directory" },
    { name: "record-kinds", kind: "directory" },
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
  [
    { name: "authorised-location.md", kind: "file" },
    { name: "authorised-location.json", kind: "file" },
    { name: "debt.md", kind: "file" },
    { name: "debt.json", kind: "file" },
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
];

const UNRUN_CLAUSE_FILE_TEXT: FileTextPort = {
  exists: vi
    .fn<FileTextPort["exists"]>()
    .mockReturnValueOnce("present")
    .mockReturnValueOnce("present")
    .mockReturnValueOnce("absent")
    .mockReturnValue("absent"),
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
    .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_FACTS_TEXT }),
  write: vi.fn<FileTextPort["write"]>(),
};

describe("readBoundCatalogue", () => {
  it("fails as a malformed catalogue, naming its rules folder, when no piece runs the clause of a check", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = UNRUN_CLAUSE_FILE_TEXT;
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[0] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[1] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[2] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[3] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[4] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[5] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[6] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    });

    expect(boundCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/rules",
        detail: "no piece runs the clause of rebinding#parameter-reassignment",
      },
    });
  });
  it("reports an unreadable catalogue in the team's own rules folder", () => {
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT, "/repo/team-rules/rules"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot, rules] = roots.value;
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "directory-unreadable",
          path: rules,
          detail: "EACCES",
        },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const boundCatalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: teamRoot,
      ruleSet: TEAM,
      installRoot: installRoot,
      inheritedRecordKinds: [],
    });

    expect(boundCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/team-rules/rules",
        detail: "EACCES",
      },
    });
    expect(vi.mocked(fileText.exists).mock.calls).toEqual([
      [{ path: "/repo/team-rules/rules" }],
      [{ path: "/repo/team-rules/rules/version-one-names.json" }],
    ]);
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("holds no catalogue when a team's rule set holds neither content nor pieces", () => {
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot] = roots.value;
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
      ruleSetRoot: teamRoot,
      ruleSet: TEAM,
      installRoot: installRoot,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/team-rules/rules" });
    expect(directory.list).not.toHaveBeenCalled();
  });
});

describe("createBoundCatalogueOf", () => {
  it("reads through the directory it was built with", () => {
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot] = roots.value;
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const readCatalogue = createBoundCatalogueOf({ directory });

    const catalogue = readCatalogue({
      fileText,
      path: PATH,
      ruleSetRoot: teamRoot,
      ruleSet: TEAM,
      installRoot: installRoot,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(directory.list).toHaveBeenCalledWith({ path: "/repo/team-rules/rules" });
  });
});
