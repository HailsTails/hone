import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import { TOOL_RULE_SET, createMemberClauseIndex } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import SHIPPED_NAMES from "./version-one-names.json" with { type: "json" };
import {
  mapClauseToNamedChecks,
  locateVersionOneNames,
  readVersionOneNames,
  VERSION_ONE_NAMES_SEGMENTS,
  versionOneNamesOf,
} from "./version-one-names.ts";

const PATH = "/install/src/infrastructure/disciplines-file/version-one-names.json";

const createHoldingFileText = (request: { readonly text: string }): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

describe("VERSION_ONE_NAMES_SEGMENTS", () => {
  it("places the map beside the version 1 selection reader", () => {
    expect(VERSION_ONE_NAMES_SEGMENTS).toEqual([
      "src",
      "infrastructure",
      "disciplines-file",
      "version-one-names.json",
    ]);
  });
});

describe("versionOneNamesOf", () => {
  it("reads the map Hone ships, giving each record kind it names its format of today", () => {
    const names = versionOneNamesOf({ document: SHIPPED_NAMES });

    assert(names.outcome === "ok", "the shipped map reads");
    expect(names.value.formatsOfToday).toEqual({
      "authorised-location": "authorised-location",
      debt: "file-carve-out",
    });
  });

  it("gives each clause its sight, a mechanical clause the checks it names, each check named under a clause that clause, and each record kind its format of today", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const namedClauses = createMemberClauseIndex({
      members: [
        {
          clause: clockSources.value,
          kind: "mechanical",
          anchor: { kind: "file" },
          checks: [{ name: "clock-sources", symptom: { name: "date-used-directly" } }],
        },
      ],
    });

    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["date-used-directly#clock-sources"],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: { debt: "file-carve-out" },
      },
    });

    expect(names).toEqual({
      outcome: "ok",
      value: {
        clauses: [
          {
            clause: clockSources.value,
            sight: { kind: "outside-the-cases" },
          },
        ],
        claimsPieceForms: [],
        namedClauses,
        clauseOfCheck: new Map([["date-used-directly#clock-sources", clockSources.value]]),
        formatsOfToday: { debt: "file-carve-out" },
      },
    });
  });

  it("fails when a record kind is given none-yet, which a kind the map leaves out already has", () => {
    const names = versionOneNamesOf({
      document: { version: 1, clauses: [], recordKinds: { debt: "none-yet" } },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: expect.stringContaining("recordKinds.debt"),
    });
  });

  it("fails when one clause is listed twice", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["a#b"],
            anchor: { kind: "file" },
          },
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["c#d"],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: "✖ CD-17#clock-sources is listed more than once",
    });
  });

  it("fails when one check is named by two clauses", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["a#b"],
            anchor: { kind: "file" },
          },
          {
            clause: "CD-18#other",
            sight: { kind: "outside-the-cases" },
            checks: ["a#b"],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({ outcome: "failed", error: "✖ a#b is named by more than one clause" });
  });

  it("names a clause with no checks and no anchor a judgement clause", () => {
    const outside = createClauseAddress("CD-32#outside");
    assert(outside.outcome === "ok");
    const namedClauses = createMemberClauseIndex({
      members: [{ clause: outside.value, kind: "judgement" }],
    });

    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [{ clause: "CD-32#outside", sight: { kind: "outside-the-cases" }, checks: [] }],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "ok",
      value: {
        clauses: [{ clause: outside.value, sight: { kind: "outside-the-cases" } }],
        claimsPieceForms: [],
        namedClauses,
        clauseOfCheck: new Map(),
        formatsOfToday: {},
      },
    });
  });

  it("reads a clause outside the cases that carries its review line", () => {
    const citeById = createClauseAddress("CD-39#cite-by-id");
    assert(citeById.outcome === "ok");
    const namedClauses = createMemberClauseIndex({
      members: [{ clause: citeById.value, kind: "judgement" }],
    });

    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-39#cite-by-id",
            sight: { kind: "outside-the-cases" },
            checks: [],
            review: "reviews cite principles by identifier",
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "ok",
      value: {
        clauses: [{ clause: citeById.value, sight: { kind: "outside-the-cases" } }],
        claimsPieceForms: [],
        namedClauses,
        clauseOfCheck: new Map(),
        formatsOfToday: {},
      },
    });
  });

  it("fails when a review line is empty", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-39#cite-by-id",
            sight: { kind: "outside-the-cases" },
            checks: [],
            review: "",
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: "✖ Too small: expected string to have >=1 characters\n  → at clauses[0].review",
    });
  });

  it("fails when a clause names a check without an anchor", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["a#b"],
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: "✖ CD-17#clock-sources needs an anchor exactly when it names a check",
    });
  });

  it("fails when a clause has an anchor but names no check", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: [],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: "✖ CD-17#clock-sources needs an anchor exactly when it names a check",
    });
  });

  it("fails when a check is no check address", () => {
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["clock-sources"],
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: expect.stringContaining("is not a check address of the form <symptom>#<check>"),
    });
  });

  it("fails with the reason when the document is not the names map", () => {
    const names = versionOneNamesOf({ document: { version: 2, clauses: [], recordKinds: {} } });

    expect(names).toEqual({
      outcome: "failed",
      error: "✖ Invalid input: expected 1\n  → at version",
    });
  });
});

describe("locateVersionOneNames", () => {
  it("finds the install's own names among its version 1 files", () => {
    const located = locateVersionOneNames({ ruleSetRoot: "/install", installRoot: "/install" });

    expect(located).toEqual(VERSION_ONE_NAMES_SEGMENTS);
  });

  it("finds any other rule set's names in its rules folder", () => {
    const located = locateVersionOneNames({ ruleSetRoot: "/repo/acme", installRoot: "/install" });

    expect(located).toEqual(["rules", "version-one-names.json"]);
  });
});

describe("readVersionOneNames", () => {
  it("fails file-malformed naming each clause of another rule set, for Hone's names as for a team's", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const text =
      '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }, { "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loops"], "anchor": { "kind": "file" } }], "recordKinds": {} }';

    const asTeam = readVersionOneNames({
      fileText: createHoldingFileText({ text }),
      path: PATH,
      ruleSet: { name: acmeRuleSet.value },
    });
    const asTool = readVersionOneNames({
      fileText: createHoldingFileText({ text }),
      path: PATH,
      ruleSet: TOOL_RULE_SET,
    });

    expect([asTeam, asTool]).toEqual([
      {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: PATH,
          detail: "✖ CD-15#loops is not a clause of this rule set",
        },
      },
      {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: PATH,
          detail: "✖ acme/ACME-1#console-calls is not a clause of this rule set",
        },
      },
    ]);
  });

  it("gives the names the map's text holds", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const text =
      '{ "version": 1, "clauses": [{ "clause": "CD-17#clock-sources", "sight": { "kind": "one-symptom", "symptom": "date-used-directly" }, "checks": ["date-used-directly#clock-sources"], "anchor": { "kind": "file" } }], "recordKinds": {} }';
    const namedClauses = createMemberClauseIndex({
      members: [
        {
          clause: clockSources.value,
          kind: "mechanical",
          anchor: { kind: "file" },
          checks: [{ name: "clock-sources", symptom: { name: "date-used-directly" } }],
        },
      ],
    });

    const names = readVersionOneNames({
      fileText: createHoldingFileText({ text }),
      path: PATH,
      ruleSet: TOOL_RULE_SET,
    });

    expect(names).toEqual({
      outcome: "ok",
      value: {
        clauses: [
          {
            clause: clockSources.value,
            sight: { kind: "one-symptom", symptom: "date-used-directly" },
          },
        ],
        claimsPieceForms: [],
        namedClauses,
        clauseOfCheck: new Map([["date-used-directly#clock-sources", clockSources.value]]),
        formatsOfToday: {},
      },
    });
  });

  it("fails file-unreadable when the map is missing, rather than giving no names", () => {
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: PATH, detail: "ENOENT" },
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionOneNames({ fileText, path: PATH, ruleSet: TOOL_RULE_SET });

    expect(names).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: PATH, detail: "ENOENT" },
    });
  });

  it("fails file-unreadable when the map cannot be read", () => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: PATH, detail: "EACCES" },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionOneNames({ fileText, path: PATH, ruleSet: TOOL_RULE_SET });

    expect(names).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: PATH, detail: "EACCES" },
    });
  });

  it("fails file-malformed with the reason when the map's text is not the names map", () => {
    const text =
      '{ "version": 1, "clauses": [{ "clause": "CD-17#clock-sources", "sight": { "kind": "outside-the-cases" }, "checks": ["a#b"], "anchor": { "kind": "file" } }, { "clause": "CD-18#other", "sight": { "kind": "outside-the-cases" }, "checks": ["a#b"], "anchor": { "kind": "file" } }], "recordKinds": {} }';

    const names = readVersionOneNames({
      fileText: createHoldingFileText({ text }),
      path: PATH,
      ruleSet: TOOL_RULE_SET,
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: "✖ a#b is named by more than one clause",
      },
    });
  });
});

describe("mapClauseToNamedChecks", () => {
  it("names the checks of the clause with the same parts, and none of another rule set's", () => {
    const owned = createClauseAddress("hone/CD-17#clock-sources");
    assert(owned.outcome === "ok");
    const team = createClauseAddress("acme/CD-17#clock-sources");
    assert(team.outcome === "ok");
    const names = versionOneNamesOf({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["date-used-directly#clock-sources"],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: {},
      },
    });
    assert(names.outcome === "ok");

    const named = [
      mapClauseToNamedChecks({ names: names.value, clause: owned.value }),
      mapClauseToNamedChecks({ names: names.value, clause: team.value }),
    ];

    expect(named).toEqual([[{ symptom: "date-used-directly", check: "clock-sources" }], []]);
  });
});
