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
  mapDocumentToVersionOneNames,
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

describe("mapDocumentToVersionOneNames", () => {
  it("reads the map Hone ships, giving each record kind it names its format of today", () => {
    const names = mapDocumentToVersionOneNames({ document: SHIPPED_NAMES, path: PATH });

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

    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
    const names = mapDocumentToVersionOneNames({
      document: { version: 1, clauses: [], recordKinds: { debt: "none-yet" } },
      path: PATH,
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["recordKinds", "debt"],
              refusal: {
                kind: "value-not-allowed",
                allowed: ["authorised-location", "file-carve-out"],
              },
            },
          ],
        },
      },
    });
  });

  it("fails when one clause is listed twice", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "clause-listed-twice", clause: clockSources.value }],
        },
      },
    });
  });

  it("fails when one check is named by two clauses", () => {
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-named-twice", check: "a#b" }],
        },
      },
    });
  });

  it("names a clause with no checks and no anchor a judgement clause", () => {
    const outside = createClauseAddress("CD-32#outside");
    assert(outside.outcome === "ok");
    const namedClauses = createMemberClauseIndex({
      members: [{ clause: outside.value, kind: "judgement" }],
    });

    const names = mapDocumentToVersionOneNames({
      path: PATH,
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

    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "review"],
              refusal: { kind: "text-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("fails when a clause names a check without an anchor", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-without-anchor", clause: clockSources.value }],
        },
      },
    });
  });

  it("fails when a clause has an anchor but names no check", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "anchor-without-check", clause: clockSources.value }],
        },
      },
    });
  });

  it("fails when a check is no check address", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const names = mapDocumentToVersionOneNames({
      path: PATH,
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: ["clock-sources"],
            anchor: { kind: "file" },
          },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "check-address-malformed",
              clause: clockSources.value,
              check: "clock-sources",
            },
          ],
        },
      },
    });
  });

  it("gives every fault of the map at once, each repeat once and before the clauses' own", () => {
    const first = createClauseAddress("CD-1#first");
    assert(first.outcome === "ok");
    const second = createClauseAddress("CD-2#second");
    assert(second.outcome === "ok");
    const names = mapDocumentToVersionOneNames({
      path: PATH,
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-1#first",
            sight: { kind: "outside-the-cases" },
            checks: ["loops", "a#b", "a#b"],
          },
          {
            clause: "CD-2#second",
            sight: { kind: "outside-the-cases" },
            checks: ["a#b"],
            anchor: { kind: "file" },
          },
          {
            clause: "CD-2#second",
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
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            { kind: "check-named-twice", check: "a#b" },
            { kind: "clause-listed-twice", clause: second.value },
            { kind: "check-address-malformed", clause: first.value, check: "loops" },
            { kind: "check-without-anchor", clause: first.value },
            { kind: "anchor-without-check", clause: second.value },
          ],
        },
      },
    });
  });

  it("fails at each key the map does not have", () => {
    const names = mapDocumentToVersionOneNames({
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-32#outside",
            sight: { kind: "outside-the-cases" },
            checks: [],
            why: "",
            by: "",
          },
        ],
        recordKinds: {},
      },
      path: PATH,
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "why"],
              refusal: { kind: "key-not-allowed" },
            },
            {
              kind: "field-refused",
              path: ["clauses", 0, "by"],
              refusal: { kind: "key-not-allowed" },
            },
          ],
        },
      },
    });
  });

  it("fails with each clause that is no clause address, before the faults of the clauses that are", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");

    const names = mapDocumentToVersionOneNames({
      path: PATH,
      document: {
        version: 1,
        clauses: [
          {
            clause: "CD-17#clock-sources",
            sight: { kind: "outside-the-cases" },
            checks: [],
            anchor: { kind: "file" },
          },
          { clause: "CD-18 other", sight: { kind: "outside-the-cases" }, checks: [] },
        ],
        recordKinds: {},
      },
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            { kind: "clause-address-malformed", clause: "CD-18 other" },
            { kind: "anchor-without-check", clause: clockSources.value },
          ],
        },
      },
    });
  });

  it("refuses record kinds that are not held by name", () => {
    const names = mapDocumentToVersionOneNames({
      document: { version: 1, clauses: [], recordKinds: ["debt"] },
      path: PATH,
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["recordKinds"],
              refusal: { kind: "wrong-type", type: "object" },
            },
          ],
        },
      },
    });
  });

  it("fails with the reason when the document is not the names map", () => {
    const names = mapDocumentToVersionOneNames({
      document: { version: 2, clauses: [], recordKinds: {} },
      path: PATH,
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-one-names",
          faults: [
            {
              kind: "field-refused",
              path: ["version"],
              refusal: { kind: "value-not-allowed", allowed: [1] },
            },
          ],
        },
      },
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
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleCalls.outcome === "ok");
    const processCalls = createClauseAddress("acme/ACME-2#process-calls");
    assert(processCalls.outcome === "ok");
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const text =
      '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }, { "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loops"], "anchor": { "kind": "file" } }, { "clause": "acme/ACME-2#process-calls", "sight": { "kind": "one-symptom", "symptom": "direct-process" }, "checks": ["direct-process#process-calls"], "anchor": { "kind": "file" } }], "recordKinds": {} }';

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
          detail: {
            kind: "version-one-names",
            faults: [{ kind: "clause-of-another-rule-set", clause: loops.value }],
          },
        },
      },
      {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: PATH,
          detail: {
            kind: "version-one-names",
            faults: [
              { kind: "clause-of-another-rule-set", clause: consoleCalls.value },
              { kind: "clause-of-another-rule-set", clause: processCalls.value },
            ],
          },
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
        error: {
          kind: "unreadable",
          path: PATH,
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionOneNames({ fileText, path: PATH, ruleSet: TOOL_RULE_SET });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: PATH,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
  });

  it("fails file-unreadable when the map cannot be read", () => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: PATH,
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionOneNames({ fileText, path: PATH, ruleSet: TOOL_RULE_SET });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: PATH,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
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
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-named-twice", check: "a#b" }],
        },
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
    const names = mapDocumentToVersionOneNames({
      path: PATH,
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
