import { assert, describe, expect, it, vi } from "vitest";

import type {
  Case,
  Check,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";
import {
  createToolRuleContent,
  type ReadRuleSetRoot,
  readToolRuleContent,
} from "./tool-catalogue.ts";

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

describe("readToolRuleContent", () => {
  it("reads the install catalogue once and builds Hone's content only when requested", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const readSymptoms = vi.fn<() => SymptomCatalogue["symptoms"]>().mockReturnValue(TOOL.symptoms);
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
      get symptoms() {
        return readSymptoms();
      },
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

    const readsBeforeRequest = readSymptoms.mock.calls.length;
    const found = catalogue.value.tool.caseNamed("does-one-job");

    expect(readsBeforeRequest).toBe(0);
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
      listed: ["hone"],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: install.value }),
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
      listed: [{ name: team.value }],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: teamRoot.value }),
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
      listed: [{ name: team.value }],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: teamRoot.value }),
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
      listed: [{ name: team.value }],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: teamRoot.value }),
    });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/tools/hone-rules/rules", detail: "EACCES" },
    });
  });

  it("holds Hone's content and two teams' content, each under its own rule set", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const acmeRoot = createAbsoluteRoot("/repo/acme");
    assert(acmeRoot.outcome === "ok");
    const zenithRoot = createAbsoluteRoot("/repo/zenith");
    assert(zenithRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const zenith = createRuleSetName("zenith");
    assert(zenith.outcome === "ok");
    const acmeCase = { ...TOOL_CASE, ruleSet: { name: acme.value }, name: "acme-audited" };
    const zenithCase = { ...TOOL_CASE, ruleSet: { name: zenith.value }, name: "zenith-audited" };
    const ruleContent = createToolRuleContent({
      boundCatalogueOf: vi
        .fn<BoundCatalogueOf>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: { ...TOOL, cases: [acmeCase] } },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { held: "catalogue", catalogue: { ...TOOL, cases: [zenithCase] } },
        }),
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: { ...TOOL, cases: [TOOL_CASE] },
    });
    const content = ruleContent.createRuleContent({
      listed: ["hone", { name: acme.value }, { name: zenith.value }],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: install.value })
        .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
        .mockReturnValueOnce({ outcome: "ok", value: zenithRoot.value }),
    });
    assert(content.outcome === "ok");

    const found = [
      content.value.caseNamed("does-one-job"),
      content.value.caseNamed("acme-audited"),
      content.value.caseNamed("zenith-audited"),
    ];

    expect(found).toEqual([
      { outcome: "ok", value: TOOL_CASE },
      { outcome: "ok", value: acmeCase },
      { outcome: "ok", value: zenithCase },
    ]);
  });

  it("refuses a team check that holds the address of one of Hone's own checks", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const teamRoot = createAbsoluteRoot("/repo/tools/hone-rules");
    assert(teamRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const honeLoops: Check = {
      name: "loops",
      symptom: { ruleSet: "hone", name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "walker" }],
    };
    const teamLoops: Check = {
      ...honeLoops,
      symptom: { ruleSet: { name: team.value }, name: "loop-keyword" },
    };
    const ruleContent = createToolRuleContent({
      boundCatalogueOf: vi.fn<BoundCatalogueOf>().mockReturnValueOnce({
        outcome: "ok",
        value: { held: "catalogue", catalogue: { ...TOOL, checks: [teamLoops] } },
      }),
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: { ...TOOL, checks: [honeLoops] },
    });

    const content = ruleContent.createRuleContent({
      listed: ["hone", { name: team.value }],
      readRuleSetRoot: vi
        .fn<ReadRuleSetRoot>()
        .mockReturnValueOnce({ outcome: "ok", value: install.value })
        .mockReturnValueOnce({ outcome: "ok", value: teamRoot.value }),
    });

    expect(content).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "team"],
      },
    });
  });

  it("stops at the first rule set's failure in the order listed, before finding the root of the next", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const acmeRoot = createAbsoluteRoot("/repo/acme");
    assert(acmeRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const beta = createRuleSetName("beta");
    assert(beta.outcome === "ok");
    const ruleContent = createToolRuleContent({
      boundCatalogueOf: vi.fn<BoundCatalogueOf>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/repo/acme/rules/direct-console.json",
          detail: "EACCES",
        },
      }),
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: TOOL,
    });
    const readRuleSetRoot = vi
      .fn<ReadRuleSetRoot>()
      .mockReturnValueOnce({ outcome: "ok", value: acmeRoot.value })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unknown-rule-set", name: "beta" },
      });

    const content = ruleContent.createRuleContent({
      listed: [{ name: acme.value }, { name: beta.value }],
      readRuleSetRoot,
    });

    expect(content).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/acme/rules/direct-console.json",
        detail: "EACCES",
      },
    });
    expect(readRuleSetRoot).toHaveBeenCalledExactlyOnceWith({ ruleSet: { name: acme.value } });
  });

  it("fails with the failure of a rule set's root it could not find", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const beta = createRuleSetName("beta");
    assert(beta.outcome === "ok");
    const boundCatalogueOf = vi.fn<BoundCatalogueOf>();
    const ruleContent = createToolRuleContent({
      boundCatalogueOf,
      fileText: FILE_TEXT,
      path: POSIX,
      installRoot: install.value,
      tool: TOOL,
    });

    const content = ruleContent.createRuleContent({
      listed: [{ name: beta.value }],
      readRuleSetRoot: vi.fn<ReadRuleSetRoot>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unknown-rule-set", name: "beta" },
      }),
    });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "unknown-rule-set", name: "beta" },
    });
    expect(boundCatalogueOf).not.toHaveBeenCalled();
  });
});
