import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { readVersionTwoNames } from "./version-two-names.ts";

const PATH = "/repo/acme/version-two-names.json";

const holding = (text: string): FileTextPort => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text }),
  write: vi.fn<FileTextPort["write"]>(),
});

describe("readVersionTwoNames", () => {
  it("reads each clause's check and title, and each definition with its facts and what it refers to", () => {
    const fileText = holding(
      '{"clauses": {"ACME-1#console-calls": {"check": "direct-console#console-calls", "title": "Console calls"}}, "symptoms": {"direct-console": {"title": "Direct console", "group": "Repository health", "mayIndicate": [{"case": "changes-a-repository", "points": [{"rule": "no-console"}]}], "breachUsuallySits": "in the source change", "seenBy": ["syntax"], "recipes": [], "correctUses": []}}, "cases": {"changes-a-repository": {"title": "Changes a repository", "standing": "accepted", "owes": [{"principle": "repository-ready"}, {"rule": "no-console"}]}}, "principles": {"repository-ready": {"title": "Repository ready"}}, "rules": {"no-console": {"title": "No console", "principle": "repository-ready", "standing": "accepted"}}}',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "ok",
      value: {
        clauses: new Map([
          [
            "ACME-1#console-calls",
            {
              check: { symptom: "direct-console", check: "console-calls" },
              title: "Console calls",
            },
          ],
        ]),
        definitions: [
          {
            kind: "principle",
            name: "repository-ready",
            title: "Repository ready",
            facts: {},
            refers: [],
          },
          {
            kind: "rule",
            name: "no-console",
            title: "No console",
            facts: { principle: "repository-ready", standing: "accepted" },
            refers: [{ kind: "principle", name: "repository-ready" }],
          },
          {
            kind: "case",
            name: "changes-a-repository",
            title: "Changes a repository",
            facts: {
              standing: "accepted",
              owes: [{ principle: "repository-ready" }, { rule: "no-console" }],
            },
            refers: [
              { kind: "principle", name: "repository-ready" },
              { kind: "rule", name: "no-console" },
            ],
          },
          {
            kind: "symptom",
            name: "direct-console",
            title: "Direct console",
            facts: {
              group: "Repository health",
              mayIndicate: [{ case: "changes-a-repository", points: [{ rule: "no-console" }] }],
              breachUsuallySits: "in the source change",
              seenBy: ["syntax"],
              recipes: [],
              correctUses: [],
            },
            refers: [
              { kind: "case", name: "changes-a-repository" },
              { kind: "rule", name: "no-console" },
            ],
          },
        ],
      },
    });
  });

  it("names no clause and defines nothing when the rule set holds no names file", () => {
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "ok",
      value: { clauses: new Map(), definitions: [] },
    });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("refuses a check named by two clauses", () => {
    const fileText = holding(
      '{ "clauses": { "ACME-1#console-calls": { "check": "direct-console#console-calls", "title": "Console calls" }, "ACME-2#console-calls": { "check": "direct-console#console-calls", "title": "Console calls" } }, "symptoms": {}, "cases": {}, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [{ kind: "check-named-twice", check: "direct-console#console-calls" }],
        },
      },
    });
  });

  it("refuses, before anything is written, a case whose name is not its hyphenated title", () => {
    const fileText = holding(
      '{ "clauses": {}, "symptoms": {}, "cases": { "changes-a-repo": { "title": "Changes a repository", "standing": "accepted", "owes": [{ "principle": "repository-ready" }] } }, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "case-misnamed",
              name: "changes-a-repo",
              title: "Changes a repository",
              titled: "changes-a-repository",
            },
          ],
        },
      },
    });
  });

  it("refuses, before anything is written, an indication that points at what its case does not owe", () => {
    const fileText = holding(
      '{ "clauses": {}, "symptoms": { "direct-console": { "title": "Direct console", "group": "Repository health", "mayIndicate": [{ "case": "changes-a-repository", "points": [{ "rule": "no-console" }] }], "breachUsuallySits": "in the source change", "seenBy": ["syntax"], "recipes": [], "correctUses": [] } }, "cases": { "changes-a-repository": { "title": "Changes a repository", "standing": "accepted", "owes": [{ "principle": "repository-ready" }] } }, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "point-unowed",
              symptom: "direct-console",
              case: "changes-a-repository",
              point: "no-console",
            },
          ],
        },
      },
    });
  });

  it("names each point of one indication that its case does not owe", () => {
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value:
          '{ "clauses": {}, "symptoms": { "direct-console": { "title": "Direct console", "group": "Repository health", "mayIndicate": [{ "case": "changes-a-repository", "points": [{ "rule": "no-console" }, { "principle": "repository-ready" }, { "rule": "no-logging" }] }], "breachUsuallySits": "in the source change", "seenBy": ["syntax"], "recipes": [], "correctUses": [] } }, "cases": { "changes-a-repository": { "title": "Changes a repository", "standing": "accepted", "owes": [{ "principle": "repository-ready" }] } }, "principles": {}, "rules": {} }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "point-unowed",
              symptom: "direct-console",
              case: "changes-a-repository",
              point: "no-console",
            },
            {
              kind: "point-unowed",
              symptom: "direct-console",
              case: "changes-a-repository",
              point: "no-logging",
            },
          ],
        },
      },
    });
  });

  it("refuses a key that is no clause", () => {
    const fileText = holding(
      '{ "clauses": { "console-calls": { "check": "direct-console#console-calls", "title": "Console calls" } }, "symptoms": {}, "cases": {}, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [{ kind: "clause-key-malformed", clause: "console-calls" }],
        },
      },
    });
  });

  it("refuses a check that is no check address", () => {
    const fileText = holding(
      '{ "clauses": { "ACME-1#console-calls": { "check": "console", "title": "Console calls" } }, "symptoms": {}, "cases": {}, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", "ACME-1#console-calls", "check"],
              refusal: { kind: "text-misformed", form: "check-address" },
            },
          ],
        },
      },
    });
  });

  it("names the faults of the listings it can read beside the fields it cannot", () => {
    const fileText = holding(
      '{ "clauses": { "ACME-1#console-calls": { "check": "direct-console#console-calls", "title": "" } }, "symptoms": { "direct-console": { "title": "Direct console", "group": "Repository health", "mayIndicate": [{ "case": "changes-a-repo", "points": [{ "rule": "no-console" }] }], "breachUsuallySits": "in the source change", "seenBy": ["syntax"], "recipes": [], "correctUses": [] } }, "cases": { "changes-a-repo": { "title": "Changes a repository", "standing": "accepted", "owes": [{ "principle": "repository-ready" }] } }, "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", "ACME-1#console-calls", "title"],
              refusal: { kind: "text-too-short", minimum: 1 },
            },
            {
              kind: "case-misnamed",
              name: "changes-a-repo",
              title: "Changes a repository",
              titled: "changes-a-repository",
            },
            {
              kind: "point-unowed",
              symptom: "direct-console",
              case: "changes-a-repo",
              point: "no-console",
            },
          ],
        },
      },
    });
  });

  it("names a clause's faults beside a symptom and a case it cannot read", () => {
    const fileText = holding(
      '{ "clauses": { "console-calls": { "check": "direct-console#console-calls", "title": "Console calls" } }, "symptoms": { "direct-console": 1 }, "cases": [], "principles": {}, "rules": {} }',
    );

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            {
              kind: "field-refused",
              path: ["symptoms", "direct-console"],
              refusal: { kind: "wrong-type", type: "object" },
            },
            {
              kind: "field-refused",
              path: ["cases"],
              refusal: { kind: "wrong-type", type: "object" },
            },
            { kind: "clause-key-malformed", clause: "console-calls" },
          ],
        },
      },
    });
  });

  it("refuses a names file that leaves out a listing", () => {
    const fileText = holding('{ "clauses": {}, "symptoms": {}, "cases": {}, "principles": {} }');

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [{ kind: "field-refused", path: ["rules"], refusal: { kind: "missing" } }],
        },
      },
    });
  });

  it("refuses a names file that is not an object, with no other fault", () => {
    const fileText = holding("3");

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: {
          kind: "version-two-names",
          faults: [
            { kind: "field-refused", path: [], refusal: { kind: "wrong-type", type: "object" } },
          ],
        },
      },
    });
  });

  it("refuses a names file that is not JSON", () => {
    const fileText = holding("{");

    const names = readVersionTwoNames({ fileText, path: PATH });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });
});
