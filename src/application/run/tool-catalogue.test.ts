import { assert, describe, expect, it, vi } from "vitest";

import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";
import { toolCatalogueOf } from "./tool-catalogue.ts";

const INSTALL = "/install";

const CATALOGUE_PATH = "/install/rules";

const POSIX: Pick<PathPort, "join"> = {
  join: vi.fn<PathPort["join"]>().mockReturnValue(CATALOGUE_PATH),
};

const FILE_TEXT: FileTextPort = {
  exists: vi.fn<FileTextPort["exists"]>(),
  read: vi.fn<FileTextPort["read"]>(),
  write: vi.fn<FileTextPort["write"]>(),
};

describe("toolCatalogueOf", () => {
  it("gives the install's catalogue, bound under the install root as Hone's own rule set through the port it is given", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const installed: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [
        { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
        {
          name: "authorised-location",
          title: "Authorised location",
          phrase: "an authorised location",
          todaysFormat: "authorised-location",
        },
      ],
      symptoms: [],
      reviewOnlyChecks: [],
      checks: [],
      namedBans: [],
    };
    const boundCatalogueOf = vi
      .fn<BoundCatalogueOf>()
      .mockReturnValueOnce({ outcome: "ok", value: { held: "catalogue", catalogue: installed } });

    const catalogue = toolCatalogueOf({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });

    expect(catalogue).toEqual({ outcome: "ok", value: installed });
    expect(boundCatalogueOf).toHaveBeenCalledExactlyOnceWith({
      fileText: FILE_TEXT,
      path: POSIX,
      ruleSetRoot: install.value,
      ruleSet: "hone",
      installRoot: install.value,
      inheritedRecordKinds: [],
    });
  });

  it("fails as a catalogue not read, absent, when the install holds no catalogue", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const boundCatalogueOf = vi
      .fn<BoundCatalogueOf>()
      .mockReturnValueOnce({ outcome: "ok", value: { held: "none" } });

    const catalogue = toolCatalogueOf({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: { kind: "catalogue-not-read", path: CATALOGUE_PATH, reason: { reason: "absent" } },
      },
    });
  });

  it("fails as a catalogue not read, unreadable, with the failure of the file that stopped the read", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const boundCatalogueOf = vi.fn<BoundCatalogueOf>().mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const catalogue = toolCatalogueOf({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: CATALOGUE_PATH,
          reason: {
            reason: "unreadable",
            failure: {
              kind: "file-unreadable",
              path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
              detail: { kind: "parser-text", parser: "node", text: "EACCES" },
            },
          },
        },
      },
    });
  });
});
