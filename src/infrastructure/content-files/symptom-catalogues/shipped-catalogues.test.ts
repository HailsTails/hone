import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { shippedCataloguesOf } from "./shipped-catalogues.ts";

const INSTALL_ROOT = "/install";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const UNLISTED: DirectoryPort = {
  list: vi.fn<DirectoryPort["list"]>(),
  create: vi.fn<DirectoryPort["create"]>(),
};

const NAMES_TEXT =
  '{ "version": 1, "clauses": [], "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" } }';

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

const INSTALL_FILE_TEXT: FileTextPort = {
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
    .mockReturnValueOnce({ outcome: "ok", value: REBINDING_FACTS_TEXT }),
  write: vi.fn<FileTextPort["write"]>(),
};

describe("shippedCataloguesOf", () => {
  it("reads the install's catalogue as Hone's own, its symptom owned by Hone", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = INSTALL_FILE_TEXT;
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
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "symptoms", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "rebinding.md", kind: "file" },
            { name: "rebinding.json", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const shippedCatalogues = shippedCataloguesOf({
      fileText,
      directory,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogues).toMatchObject({
      outcome: "ok",
      value: [
        {
          ruleSet: "hone",
          catalogue: { symptoms: [{ ruleSet: "hone", name: "rebinding" }], checks: [] },
        },
      ],
    });
  });

  it("fails naming the catalogue's path when the install holds none", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{ "version": 1, "clauses": [], "recordKinds": {} }',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shippedCatalogues = shippedCataloguesOf({
      fileText,
      directory: UNLISTED,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogues).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/rules",
        detail: "the install holds no symptom catalogue",
      },
    });
  });

  it("fails with the load failure when the install's rule items cannot be listed", () => {
    const roots = everyOk({
      entries: [INSTALL_ROOT, "/install/rules"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, rules] = roots.value;
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{ "version": 1, "clauses": [], "recordKinds": {} }',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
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

    const shippedCatalogues = shippedCataloguesOf({
      fileText,
      directory,
      path: PATH,
      installRoot: installRoot,
    });

    expect(shippedCatalogues).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/install/rules", detail: "EACCES" },
    });
  });

  it("fails with the load failure when the catalogue cannot be read", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
          detail: "EACCES",
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shippedCatalogues = shippedCataloguesOf({
      fileText,
      directory: UNLISTED,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogues).toMatchObject({
      outcome: "failed",
      error: { kind: "file-unreadable" },
    });
  });
});
