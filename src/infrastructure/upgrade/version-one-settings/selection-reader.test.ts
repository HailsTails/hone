import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createDefaultPathPort } from "../../node/path-port.ts";
import { readSelectionFile, readVersionOneSettingsText } from "./selection-reader.ts";

const PATH = createDefaultPathPort({});

describe("readSelectionFile", () => {
  it("reads and parses the disciplines.json text into the selection file", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRules = createRepoPath("team-rules");
    assert(teamRules.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value:
          '{\n  "version": 1,\n  "ruleSets": { "team": "team-rules" },\n  "clauses": { "team/TM-1#no-tmp-files": "audit" },\n  "exclude": ["vendor"]\n}\n',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const clauses = createMemberClauseIndex({
      members: [{ clause: noTmpFiles.value, choice: { state: "run", mechanism: "walker" } }],
    });
    const clauseSettings = createMemberClauseIndex({ members: [] });

    const reading = readSelectionFile({ fileText, path });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        ruleSets: [[team.value, { location: "folder", path: teamRules.value }]],
        clauses,
        exclude: [vendor.value],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings,
        checkEditions: "pinned",
      },
    });
  });

  it("is file-unreadable, naming the file, when no disciplines.json can be read", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path,
          detail: {
            kind: "parser-text",
            parser: "node",
            text: "ENOENT: no such file or directory",
          },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const reading = readSelectionFile({ fileText, path });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT: no such file or directory" },
      },
    });
  });
});

describe("readVersionOneSettingsText", () => {
  it("hands on the selection file, the defaults it states and the text it was read from", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const text =
      '{\r\n    "version": 1,\r\n    "ruleSets": {},\r\n    "clauses": { "CD-15#loops": "eslint" },\r\n    "checkEditions": "pinned"\r\n}\r\n';
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const clauses = createMemberClauseIndex({
      members: [{ clause: loops.value, choice: { state: "run", mechanism: "eslint" } }],
    });
    const clauseSettings = createMemberClauseIndex({ members: [] });

    const reading = readVersionOneSettingsText({ fileText, path });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        file: {
          version: 1,
          ruleSets: [],
          clauses,
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings,
          checkEditions: "pinned",
        },
        stated: ["version", "ruleSets", "checks", "checkEditions"],
        text,
      },
    });
  });

  it("refuses a selection file it cannot read, as readSelectionFile does", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path,
          detail: {
            kind: "parser-text",
            parser: "node",
            text: "ENOENT: no such file or directory",
          },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const reading = readVersionOneSettingsText({ fileText, path });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT: no such file or directory" },
      },
    });
  });

  it("refuses a malformed selection file, naming it", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 1, "ruleSets": {} }' }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const reading = readVersionOneSettingsText({ fileText, path });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path,
        detail: {
          kind: "version-one-settings",
          faults: [{ kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } }],
        },
      },
    });
  });
});
