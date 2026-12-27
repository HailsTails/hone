import { assert, describe, expect, it, vi } from "vitest";

import type { Case, SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";
import { createToolRuleContent, readToolRuleContent } from "./tool-catalogue.ts";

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

const TOOL_CASE: Case = {
  ruleSet: "hone",
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [],
};

const TOOL: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" }],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

describe("readToolRuleContent", () => {
  it("gives the install's rule content, bound under the install root as Hone's own rule set through the port it is given", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const installed: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [TOOL_CASE],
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

    const catalogue = readToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });
    assert(catalogue.outcome === "ok");

    const found = catalogue.value.tool.caseNamed("does-one-job");

    expect(found).toEqual({
      outcome: "ok",
      value: TOOL_CASE,
    });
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

    const catalogue = readToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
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
        path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
        detail: "EACCES",
      },
    });

    const catalogue = readToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: CATALOGUE_PATH,
          reason: {
            reason: "unreadable",
            failure: {
              kind: "file-unreadable",
              path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
              detail: "EACCES",
            },
          },
        },
      },
    });
  });
});

describe("createToolRuleContent", () => {
  it("holds Hone's own listed rule set from the tool's catalogue without reading it again", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const boundCatalogueOf = vi.fn<BoundCatalogueOf>();
    const ruleContent = createToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: { ...TOOL, cases: [TOOL_CASE] },
    });

    const content = ruleContent.createRuleContent({
      listed: [{ ruleSet: "hone", ruleSetRoot: install.value }],
    });
    assert(content.outcome === "ok");

    const found = content.value.caseNamed("does-one-job");

    expect(found).toEqual({ outcome: "ok", value: TOOL_CASE });
    expect(boundCatalogueOf).not.toHaveBeenCalled();
  });

  it("reads a team's catalogue at its root, handing it Hone's record kinds, and holds its content", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const teamRoot = createAbsoluteRoot("/repo/tools/hone-rules");
    assert(teamRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamCase = { ...TOOL_CASE, ruleSet: { name: team.value }, name: "audited" };
    const boundCatalogueOf = vi.fn<BoundCatalogueOf>().mockReturnValueOnce({
      outcome: "ok",
      value: { held: "catalogue", catalogue: { ...TOOL, cases: [teamCase] } },
    });
    const ruleContent = createToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: TOOL,
    });

    const content = ruleContent.createRuleContent({
      listed: [{ ruleSet: { name: team.value }, ruleSetRoot: teamRoot.value }],
    });
    assert(content.outcome === "ok");

    const found = content.value.caseNamed("audited");

    expect(found).toEqual({ outcome: "ok", value: teamCase });
    expect(boundCatalogueOf).toHaveBeenCalledExactlyOnceWith({
      fileText: FILE_TEXT,
      path: POSIX,
      ruleSetRoot: teamRoot.value,
      ruleSet: { name: team.value },
      installRoot: install.value,
      inheritedRecordKinds: TOOL.recordKinds,
    });
  });

  it("holds nothing of a team whose rule set has no catalogue", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const teamRoot = createAbsoluteRoot("/repo/tools/hone-rules");
    assert(teamRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleContent = createToolRuleContent({
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValueOnce({ outcome: "ok", value: { held: "none" } }),
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: TOOL,
    });

    const content = ruleContent.createRuleContent({
      listed: [{ ruleSet: { name: team.value }, ruleSetRoot: teamRoot.value }],
    });
    assert(content.outcome === "ok");

    const found = content.value.caseNamed("audited");

    expect(found).toEqual({
      outcome: "failed",
      error: { kind: "case-name-unheld", case: "audited" },
    });
  });

  it("fails with the failure of a team catalogue it could not read", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const teamRoot = createAbsoluteRoot("/repo/tools/hone-rules");
    assert(teamRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleContent = createToolRuleContent({
      boundCatalogueOf: vi.fn<BoundCatalogueOf>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/tools/hone-rules/rules", detail: "EACCES" },
      }),
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: TOOL,
    });

    const content = ruleContent.createRuleContent({
      listed: [{ ruleSet: { name: team.value }, ruleSetRoot: teamRoot.value }],
    });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/tools/hone-rules/rules", detail: "EACCES" },
    });
  });
});
