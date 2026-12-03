import { describe, expect, it, vi } from "vitest";

import type {
  DirectoryEntry,
  DirectoryPort,
} from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createBoundCatalogueOf, readBoundCatalogue } from "./bound-catalogue.ts";

const INSTALL_ROOT = absoluteRootOf("/install");

const TEAM_ROOT = absoluteRootOf("/repo/team-rules");

const TEAM = { name: ruleSetNameOf("team") };

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const NAMES_TEXT =
  '{ "version": 1, "clauses": [{ "clause": "CD-44#parameter-reassignment", "sight": { "kind": "one-symptom", "symptom": "rebinding" }, "checks": ["rebinding#parameter-reassignment"], "anchor": { "kind": "file" } }], "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" } }';

const MAKES_A_NEW_VALUE_TEXT =
  '# Makes a new value from what it has\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "no-hidden-effects" }] }\n```\n';

const NO_HIDDEN_EFFECTS_TEXT = "# No hidden effects\n\n```json\n{}\n```\n";

const AUTHORISED_LOCATION_TEXT =
  '# Authorised location\n\n```json\n{ "phrase": "an authorised location" }\n```\n';

const DEBT_TEXT = '# Debt\n\n```json\n{ "phrase": "debt" }\n```\n';

const REBINDING_TEXT =
  '# Rebinding\n\n```json\n{ "group": "Effects and state", "seen": "A `let` assigned again.", "mayIndicate": [{ "case": "makes-a-new-value-from-what-it-has", "points": [{ "principle": "no-hidden-effects" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n';

const PARAMETER_REASSIGNMENT_TEXT = "# parameter-reassignment\n\n```json\n{}\n```\n";

const NO_CLAUSES_NAMES_TEXT =
  '{ "version": 1, "clauses": [], "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" } }';

const RECORD_KINDS_LISTINGS: readonly DirectoryEntry[][] = [
  [{ name: "record-kinds", kind: "directory" }],
  [
    { name: "authorised-location.md", kind: "file" },
    { name: "debt.md", kind: "file" },
  ],
];

const RECORD_KINDS: readonly RecordKind[] = [
  {
    name: "authorised-location",
    title: "Authorised location",
    phrase: "an authorised location",
    todaysFormat: "authorised-location",
  },
  { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
];

const CATALOGUE_LISTINGS: readonly DirectoryEntry[][] = [
  [
    { name: "cases", kind: "directory" },
    { name: "principles", kind: "directory" },
    { name: "record-kinds", kind: "directory" },
    { name: "typescript", kind: "directory" },
  ],
  [{ name: "makes-a-new-value-from-what-it-has.md", kind: "file" }],
  [{ name: "no-hidden-effects.md", kind: "file" }],
  [
    { name: "authorised-location.md", kind: "file" },
    { name: "debt.md", kind: "file" },
  ],
  [{ name: "symptoms", kind: "directory" }],
  [
    { name: "rebinding", kind: "directory" },
    { name: "rebinding.md", kind: "file" },
  ],
  [{ name: "parameter-reassignment.md", kind: "file" }],
];

describe("readBoundCatalogue", () => {
  it("fails as a malformed catalogue, naming its rules folder, when no piece runs the clause of a check", () => {
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("absent")
        .mockReturnValue("absent"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: MAKES_A_NEW_VALUE_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: NO_HIDDEN_EFFECTS_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: REBINDING_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: PARAMETER_REASSIGNMENT_TEXT }),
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
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[5] })
        .mockReturnValueOnce({ outcome: "ok", value: CATALOGUE_LISTINGS[6] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    expect(
      readBoundCatalogue({
        fileText,
        directory,
        path: PATH,
        ruleSetRoot: INSTALL_ROOT,
        ruleSet: "hone",
        installRoot: INSTALL_ROOT,
        inheritedRecordKinds: [],
      }),
    ).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/rules",
        detail: "no piece runs the clause of rebinding#parameter-reassignment",
      },
    });
  });
  it("holds a catalogue that has no check to bind", () => {
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: NO_CLAUSES_NAMES_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_TEXT })
        .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: RECORD_KINDS_LISTINGS[0] })
        .mockReturnValueOnce({ outcome: "ok", value: RECORD_KINDS_LISTINGS[1] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const catalogue = readBoundCatalogue({
      fileText,
      directory,
      path: PATH,
      ruleSetRoot: INSTALL_ROOT,
      ruleSet: "hone",
      installRoot: INSTALL_ROOT,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({
      outcome: "ok",
      value: {
        held: "catalogue",
        catalogue: {
          principles: [],
          rules: [],
          cases: [],
          recipes: [],
          recordKinds: RECORD_KINDS,
          symptoms: [],
          clauses: [],
          checks: [],
          namedBans: [],
        },
      },
    });
  });

  it("reports an unreadable catalogue in the team's own rules folder", () => {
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
          path: absoluteRootOf("/repo/team-rules/rules"),
          detail: "EACCES",
        },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    expect(
      readBoundCatalogue({
        fileText,
        directory,
        path: PATH,
        ruleSetRoot: TEAM_ROOT,
        ruleSet: TEAM,
        installRoot: INSTALL_ROOT,
        inheritedRecordKinds: [],
      }),
    ).toEqual({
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
      ruleSetRoot: TEAM_ROOT,
      ruleSet: TEAM,
      installRoot: INSTALL_ROOT,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/team-rules/rules" });
    expect(directory.list).not.toHaveBeenCalled();
  });
});

describe("createBoundCatalogueOf", () => {
  it("reads through the directory it was built with", () => {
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
      ruleSetRoot: TEAM_ROOT,
      ruleSet: TEAM,
      installRoot: INSTALL_ROOT,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({ outcome: "ok", value: { held: "none" } });
    expect(directory.list).toHaveBeenCalledWith({ path: "/repo/team-rules/rules" });
  });
});
