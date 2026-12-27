import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { createCatalogueReader, createRuleSetSettingsSources } from "./catalogue-readers.ts";

describe("createCatalogueReader", () => {
  it("refuses a catalogue whose version 1 names are malformed, naming their file", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const readCatalogue = createCatalogueReader({
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
    });

    const catalogue = readCatalogue({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });
});

describe("createRuleSetSettingsSources", () => {
  it("refuses a team's catalogue whose version 1 names are malformed, naming their file", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot("/repo/team-rules");
    assert(ruleSetRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const catalogue = createRuleSetSettingsSources({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      toolRecordKinds: [],
    }).catalogue({ ruleSetRoot: ruleSetRoot.value, ruleSet: { name: team.value } });

    expect(catalogue).toEqual({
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
});
