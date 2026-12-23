import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readShippedCatalogue } from "./shipped-catalogue.ts";

const INSTALL_ROOT = "/install";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const UNLISTED: DirectoryPort = {
  list: vi.fn<DirectoryPort["list"]>(),
  create: vi.fn<DirectoryPort["create"]>(),
};

const LOOPS_NAMES_TEXT = `{ "version": 1, "recordKinds": { "authorised-location": "authorised-location", "debt": "file-carve-out" }, "clauses": [{ "clause": "CD-15#loops", "sight": { "kind": "outside-the-cases" }, "review": "a reviewer reads it", "checks": [] }] }`;

const createInstallPorts = (request: {
  readonly clausesRead: ReturnType<FileTextPort["read"]>;
}): { readonly fileText: FileTextPort; readonly directory: DirectoryPort } => ({
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: LOOPS_NAMES_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: "# Authorised location\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "an authorised location" }' })
      .mockReturnValueOnce({ outcome: "ok", value: "# Debt\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "debt" }' })
      .mockReturnValueOnce(request.clausesRead),
    write: vi.fn<FileTextPort["write"]>(),
  },
  directory: {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "record-kinds", kind: "directory" }] })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "authorised-location.md", kind: "file" },
          { name: "authorised-location.json", kind: "file" },
          { name: "debt.md", kind: "file" },
          { name: "debt.json", kind: "file" },
        ],
      }),
    create: vi.fn<DirectoryPort["create"]>(),
  },
});

describe("readShippedCatalogue", () => {
  it("reads the install's catalogue and version 1 clauses as Hone's own", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    const loops = createClauseAddress("CD-15#loops");
    assert(installRoot.outcome === "ok");
    assert(loops.outcome === "ok");
    const { fileText, directory } = createInstallPorts({
      clausesRead: { outcome: "ok", value: LOOPS_NAMES_TEXT },
    });
    const versionOneClauses = createMemberClauseIndex({
      members: [{ clause: loops.value, sight: { kind: "sees-no-symptom" }, checks: [] }],
    });

    const shippedCatalogue = readShippedCatalogue({
      fileText,
      directory,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogue).toEqual({
      outcome: "ok",
      value: {
        catalogue: {
          principles: [],
          rules: [],
          cases: [],
          recipes: [],
          recordKinds: [
            {
              name: "authorised-location",
              title: "Authorised location",
              phrase: "an authorised location",
              todaysFormat: "authorised-location",
            },
            { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
          ],
          symptoms: [],
          reviewOnlyChecks: [],
          checks: [],
          namedBans: [],
        },
        versionOneClauses,
      },
    });
  });

  it("fails with the load failure when the version 1 clauses cannot be read after the catalogue", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { fileText, directory } = createInstallPorts({
      clausesRead: {
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
          detail: { kind: "parser-text", parser: "node", text: "EIO" },
        },
      },
    });

    const shippedCatalogue = readShippedCatalogue({
      fileText,
      directory,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "EIO" },
      },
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

    const shippedCatalogue = readShippedCatalogue({
      fileText,
      directory: UNLISTED,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/rules",
        detail: { kind: "symptom-catalogue-missing" },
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
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const shippedCatalogue = readShippedCatalogue({
      fileText,
      directory,
      path: PATH,
      installRoot: installRoot,
    });

    expect(shippedCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/rules",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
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
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shippedCatalogue = readShippedCatalogue({
      fileText,
      directory: UNLISTED,
      path: PATH,
      installRoot: installRoot.value,
    });

    expect(shippedCatalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});
