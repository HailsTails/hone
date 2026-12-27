import { assert, describe, expect, it, vi } from "vitest";

import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  ToolUpgradeCatalogue,
  UpgradeCatalogue,
  VersionOneClause,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { FileUnreadable } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import {
  createClauseIndex,
  createMemberClauseIndex,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { BoundCatalogueOf } from "../../ports/symptom-catalogue-repository.ts";
import { readToolUpgradeContent, type UpgradeCatalogueReads } from "./tool-upgrade-content.ts";

const INSTALL = "/install";

const FILE_TEXT: FileTextPort = {
  exists: vi.fn<FileTextPort["exists"]>(),
  read: vi.fn<FileTextPort["read"]>(),
  write: vi.fn<FileTextPort["write"]>(),
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [
    {
      ruleSet: "hone",
      name: "does-one-job",
      title: "Does one job",
      standing: "accepted",
      owes: [],
    },
  ],
  recipes: [],
  recordKinds: [
    { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
    {
      name: "authorised-location",
      title: "Authorised location",
      phrase: "authorised location",
      todaysFormat: "none-yet",
    },
  ],
  symptoms: [],
  reviewOnlyChecks: [],
  namedBans: [],
  checks: [
    {
      symptom: { ruleSet: "hone", name: "direct-console" },
      name: "console-calls",
      page: "direct-console/console-calls.md",
      forms: [],
      findingSpecifics: [],
      engines: [],
    },
    {
      symptom: { ruleSet: "hone", name: "direct-console" },
      name: "console-errors",
      page: "direct-console/console-errors.md",
      forms: [],
      findingSpecifics: [],
      engines: [],
    },
  ],
};

const SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: createMemberClauseIndex({ members: [] }),
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: createMemberClauseIndex({ members: [] }),
  checkEditions: "pinned",
};

const UNREADABLE: FileUnreadable = {
  kind: "file-unreadable",
  path: "/repo/disciplines.json",
  detail: "EACCES",
};

describe("readToolUpgradeContent", () => {
  it("gives the record kinds and the checks of Hone's own catalogue", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const tool: ToolUpgradeCatalogue = {
      catalogue: CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [] }),
    };

    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({ outcome: "ok", value: tool }),
      readTeamCatalogues: vi.fn<UpgradeCatalogueReads["readTeamCatalogues"]>(),
    });

    assert(content.outcome === "ok");
    expect([content.value.toolRecordKinds, content.value.toolChecks]).toEqual([
      [
        { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" },
        {
          name: "authorised-location",
          title: "Authorised location",
          phrase: "authorised location",
          todaysFormat: "none-yet",
        },
      ],
      ["direct-console#console-calls", "direct-console#console-errors"],
    ]);
  });

  it("holds Hone's own catalogue as the tool's rule content", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const tool: ToolUpgradeCatalogue = {
      catalogue: CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [] }),
    };
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({ outcome: "ok", value: tool }),
      readTeamCatalogues: vi.fn<UpgradeCatalogueReads["readTeamCatalogues"]>(),
    });
    assert(content.outcome === "ok");

    const found = content.value.ruleContent.tool.caseNamed("does-one-job");

    expect(found).toEqual({
      outcome: "ok",
      value: {
        ruleSet: "hone",
        name: "does-one-job",
        title: "Does one job",
        standing: "accepted",
        owes: [],
      },
    });
  });

  it("hands its rule content the port and the install root it is given", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const boundCatalogueOf = vi
      .fn<BoundCatalogueOf>()
      .mockReturnValueOnce({ outcome: "ok", value: { held: "none" } });
    const path = { join: vi.fn() };
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path,
      installRoot: install.value,
      boundCatalogueOf,
      readToolCatalogue: () => ({
        outcome: "ok",
        value: {
          catalogue: CATALOGUE,
          versionOneClauses: createMemberClauseIndex({ members: [] }),
        },
      }),
      readTeamCatalogues: vi.fn<UpgradeCatalogueReads["readTeamCatalogues"]>(),
    });
    assert(content.outcome === "ok");

    content.value.ruleContent.createRuleContent({
      listed: [{ name: acme.value }],
      readRuleSetRoot: () => ({ outcome: "ok", value: install.value }),
    });

    expect(boundCatalogueOf).toHaveBeenCalledExactlyOnceWith({
      fileText: FILE_TEXT,
      path,
      ruleSetRoot: install.value,
      ruleSet: { name: acme.value },
      installRoot: install.value,
      inheritedRecordKinds: CATALOGUE.recordKinds,
    });
  });

  it("fails with the failure of Hone's own catalogue it could not read, reading no team", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const readTeamCatalogues = vi.fn<UpgradeCatalogueReads["readTeamCatalogues"]>();

    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({ outcome: "failed", error: UNREADABLE }),
      readTeamCatalogues,
    });

    expect([content, readTeamCatalogues.mock.calls]).toEqual([
      { outcome: "failed", error: UNREADABLE },
      [],
    ]);
  });

  it("reads the team catalogues of a selection with the record kinds Hone's own catalogue gives", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const readTeamCatalogues = vi
      .fn<UpgradeCatalogueReads["readTeamCatalogues"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [] });
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({
        outcome: "ok",
        value: {
          catalogue: CATALOGUE,
          versionOneClauses: createMemberClauseIndex({ members: [] }),
        },
      }),
      readTeamCatalogues,
    });
    assert(content.outcome === "ok");

    const versionOne = content.value.readVersionOneContent({ selection: SELECTION });

    expect(versionOne.outcome).toBe("ok");
    expect(readTeamCatalogues).toHaveBeenCalledExactlyOnceWith({
      selection: SELECTION,
      toolRecordKinds: CATALOGUE.recordKinds,
    });
  });

  it("gives the version 1 clauses of Hone's own catalogue beside a team catalogue's", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const honeAddress = createClauseAddress("hone/CD-2#cast-expressions");
    assert(honeAddress.outcome === "ok");
    const acmeAddress = createClauseAddress("acme/ACME-1#draft-calls");
    assert(acmeAddress.outcome === "ok");
    const honeClause: VersionOneClause = {
      clause: honeAddress.value,
      sight: { kind: "sees-no-symptom" },
      checks: [],
    };
    const acmeClause: VersionOneClause = { ...honeClause, clause: acmeAddress.value };
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({
        outcome: "ok",
        value: {
          catalogue: { ...CATALOGUE, checks: [] },
          versionOneClauses: createMemberClauseIndex({ members: [honeClause] }),
        },
      }),
      readTeamCatalogues: () => ({
        outcome: "ok",
        value: [
          {
            ruleSet: { name: acme.value },
            catalogue: { ...CATALOGUE, cases: [], checks: [] },
            versionOneClauses: createMemberClauseIndex({ members: [acmeClause] }),
          },
        ],
      }),
    });
    assert(content.outcome === "ok");
    const clauses = createMemberClauseIndex({ members: [honeClause, acmeClause] });
    const clauseChecks = createClauseIndex({
      entries: [
        [honeAddress.value, []],
        [acmeAddress.value, []],
      ],
    });

    const versionOne = content.value.readVersionOneContent({ selection: SELECTION });

    expect(versionOne).toEqual({
      outcome: "ok",
      value: {
        clauses,
        clauseChecks,
        held: { outcome: "ok", value: { checks: [], clauseChecks } },
      },
    });
  });

  it("gives the version 1 clauses of every team catalogue it reads", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const acmeAddress = createClauseAddress("acme/ACME-1#draft-calls");
    assert(acmeAddress.outcome === "ok");
    const betaAddress = createClauseAddress("beta/BETA-1#loose-calls");
    assert(betaAddress.outcome === "ok");
    const acmeClause: VersionOneClause = {
      clause: acmeAddress.value,
      sight: { kind: "sees-no-symptom" },
      checks: [],
    };
    const betaClause: VersionOneClause = { ...acmeClause, clause: betaAddress.value };
    const teams: readonly UpgradeCatalogue[] = [
      {
        ruleSet: acmeAddress.value.ruleSet,
        catalogue: { ...CATALOGUE, cases: [], checks: [] },
        versionOneClauses: createMemberClauseIndex({ members: [acmeClause] }),
      },
      {
        ruleSet: betaAddress.value.ruleSet,
        catalogue: { ...CATALOGUE, cases: [], checks: [] },
        versionOneClauses: createMemberClauseIndex({ members: [betaClause] }),
      },
    ];
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({
        outcome: "ok",
        value: {
          catalogue: { ...CATALOGUE, checks: [] },
          versionOneClauses: createMemberClauseIndex({ members: [] }),
        },
      }),
      readTeamCatalogues: () => ({ outcome: "ok", value: teams }),
    });
    assert(content.outcome === "ok");
    const clauses = createMemberClauseIndex({ members: [acmeClause, betaClause] });
    const clauseChecks = createClauseIndex({
      entries: [
        [acmeAddress.value, []],
        [betaAddress.value, []],
      ],
    });

    const versionOne = content.value.readVersionOneContent({ selection: SELECTION });

    expect(versionOne).toEqual({
      outcome: "ok",
      value: {
        clauses,
        clauseChecks,
        held: { outcome: "ok", value: { checks: [], clauseChecks } },
      },
    });
  });

  it("fails with the failure of a team catalogue it could not read", () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const content = readToolUpgradeContent({
      fileText: FILE_TEXT,
      path: { join: vi.fn() },
      installRoot: install.value,
      boundCatalogueOf: vi.fn<BoundCatalogueOf>(),
      readToolCatalogue: () => ({
        outcome: "ok",
        value: {
          catalogue: CATALOGUE,
          versionOneClauses: createMemberClauseIndex({ members: [] }),
        },
      }),
      readTeamCatalogues: () => ({ outcome: "failed", error: UNREADABLE }),
    });
    assert(content.outcome === "ok");

    const versionOne = content.value.readVersionOneContent({ selection: SELECTION });

    expect(versionOne).toEqual({ outcome: "failed", error: UNREADABLE });
  });
});
