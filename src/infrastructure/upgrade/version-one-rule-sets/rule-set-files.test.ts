import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import { clauseIdSchema, disciplineIdSchema } from "../../hone-config-file/identifiers.ts";
import { createDefaultFileTextPort } from "../../node/file-system/file-text-port.ts";
import { createDefaultPathPort, createPathPort } from "../../node/path-port.ts";
import { createRuleSetFiles } from "./rule-set-files.ts";

const PATH = createDefaultPathPort({});

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const RULE_SET_FILES = createRuleSetFiles({ fileText: createDefaultFileTextPort({}), path: PATH });

const AUDIT = "walker";

const ESLINT = "eslint" as const;

const TEAM_ROOT = "/repository/team-rules";

const INSTALL_ROOT = "/install";

const mechanicalDiscipline = (request: {
  readonly id: string;
  readonly clause: string;
  readonly mechanism: EngineId;
}): DisciplineFile => ({
  version: 1,
  id: disciplineIdSchema.parse(request.id),
  clauses: [
    {
      kind: "mechanical",
      id: clauseIdSchema.parse(request.clause),
      mechanisms: [request.mechanism],
      anchor: { kind: "keyword", keyword: "class" },
      exceptions: "allowed",
      cases: { flag: [], allow: [] },
    },
  ],
});

const TM_1 = mechanicalDiscipline({ id: "TM-1", clause: "no-tmp-files", mechanism: AUDIT });

describe("createRuleSetFiles discipline", () => {
  it("reads the discipline file at the rule set's rules folder when it is present", () => {
    const installRoot = POSIX_PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = POSIX_PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const text =
      '{"version":1,"id":"TM-1","clauses":[{"kind":"mechanical","id":"no-tmp-files","summary":"Uses no temporary files","mechanisms":["audit"],"anchor":{"kind":"keyword","keyword":"class"},"cases":{"flag":[{"name":"flagged","fileName":"src/a.ts","source":"class A {}","expectedLines":[1]}],"allow":[{"name":"allowed","fileName":"src/b.ts","source":"const b = 1;","expectedLines":[]}]}}]}';
    const readText = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text });
    const fileExists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const ruleSetFiles = createRuleSetFiles({
      fileText: { read: readText, exists: fileExists, write: vi.fn<FileTextPort["write"]>() },
      path: POSIX_PATH,
    });

    const held = ruleSetFiles.discipline({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: tm1.value,
    });

    expect({ held, asked: fileExists.mock.calls, read: readText.mock.calls }).toEqual({
      held: {
        outcome: "ok",
        value: {
          held: "present",
          file: {
            version: 1,
            id: "TM-1",
            clauses: [
              {
                kind: "mechanical",
                id: "no-tmp-files",
                mechanisms: ["walker"],
                anchor: { kind: "keyword", keyword: "class" },
                exceptions: "allowed",
                cases: {
                  flag: [
                    {
                      name: "flagged",
                      fileName: "src/a.ts",
                      source: "class A {}",
                      expectedLines: [1],
                    },
                  ],
                  allow: [
                    {
                      name: "allowed",
                      fileName: "src/b.ts",
                      source: "const b = 1;",
                      expectedLines: [],
                    },
                  ],
                },
              },
            ],
          },
        },
      },
      asked: [[{ path: "/repository/team-rules/rules/TM-1/discipline.json" }]],
      read: [[{ path: "/repository/team-rules/rules/TM-1/discipline.json" }]],
    });
  });

  it("holds nothing, reading nothing, when the rule set's rules folder holds no such discipline file", () => {
    const installRoot = POSIX_PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = POSIX_PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const cd99 = createDisciplineId("CD-99");
    assert(cd99.outcome === "ok");
    const readText = vi.fn<FileTextPort["read"]>();
    const fileExists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const ruleSetFiles = createRuleSetFiles({
      fileText: { read: readText, exists: fileExists, write: vi.fn<FileTextPort["write"]>() },
      path: POSIX_PATH,
    });

    const held = ruleSetFiles.discipline({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: cd99.value,
    });

    expect({ held, asked: fileExists.mock.calls, read: readText.mock.calls }).toEqual({
      held: { outcome: "ok", value: { held: "absent" } },
      asked: [[{ path: "/repository/team-rules/rules/CD-99/discipline.json" }]],
      read: [],
    });
  });
});

describe("createRuleSetFiles piece", () => {
  it("reads the piece file at the rule set's mechanism folder when it is present", () => {
    const installRoot = POSIX_PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = POSIX_PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const text =
      '{"version":1,"discipline":"TM-1","mechanism":"audit","clauses":[{"clause":"no-tmp-files","settings":{"module":"no-tmp-files.ts"}}]}';
    const readText = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text });
    const fileExists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const ruleSetFiles = createRuleSetFiles({
      fileText: { read: readText, exists: fileExists, write: vi.fn<FileTextPort["write"]>() },
      path: POSIX_PATH,
    });

    const held = ruleSetFiles.piece({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: TM_1,
      mechanism: AUDIT,
    });

    expect({ held, asked: fileExists.mock.calls, read: readText.mock.calls }).toEqual({
      held: {
        outcome: "ok",
        value: {
          held: "present",
          file: {
            version: 1,
            discipline: "TM-1",
            mechanism: "walker",
            clauses: [
              {
                clause: "no-tmp-files",
                settings: { module: "no-tmp-files.ts" },
                clauseSettings: {},
                editions: { declared: ["1"], default: "1", latest: "1" },
                pieceRoot: "/repository/team-rules/mechanisms/audit/TM-1",
              },
            ],
          },
        },
      },
      asked: [[{ path: "/repository/team-rules/mechanisms/audit/TM-1/piece.json" }]],
      read: [[{ path: "/repository/team-rules/mechanisms/audit/TM-1/piece.json" }]],
    });
  });

  it("holds nothing, reading nothing, when the rule set's mechanism folder holds no piece file", () => {
    const installRoot = POSIX_PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = POSIX_PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const readText = vi.fn<FileTextPort["read"]>();
    const fileExists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const ruleSetFiles = createRuleSetFiles({
      fileText: { read: readText, exists: fileExists, write: vi.fn<FileTextPort["write"]>() },
      path: POSIX_PATH,
    });

    const held = ruleSetFiles.piece({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: TM_1,
      mechanism: ESLINT,
    });

    expect({ held, asked: fileExists.mock.calls, read: readText.mock.calls }).toEqual({
      held: { outcome: "ok", value: { held: "absent" } },
      asked: [[{ path: "/repository/team-rules/mechanisms/eslint/TM-1/piece.json" }]],
      read: [],
    });
  });
});

describe("createRuleSetFiles checks", () => {
  it("gives a clause of a named rule set no checks", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRuleSet = createRuleSetName("team");
    assert(teamRuleSet.outcome === "ok");
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const noTmpFiles = createClauseId("no-tmp-files");
    assert(noTmpFiles.outcome === "ok");

    const read = RULE_SET_FILES.checks({
      installRoot: installRoot.value,
      clause: {
        ruleSet: { name: teamRuleSet.value },
        discipline: tm1.value,
        clause: noTmpFiles.value,
      },
    });

    expect(read).toEqual({ outcome: "ok", value: [] });
  });

  it("reads a clause of the tool's own rule set its checks from the install's names map, failing where the install holds no map", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");

    const read = RULE_SET_FILES.checks({
      installRoot: installRoot.value,
      clause: {
        ruleSet: TOOL_RULE_SET,
        discipline: cd14.value,
        clause: classSyntax.value,
      },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: PATH.join({
          segments: [
            installRoot.value,
            "src",
            "infrastructure",
            "upgrade",
            "version-one-names",
            "version-one-names.json",
          ],
        }),
        detail: expect.any(String),
      },
    });
  });
});

describe("createRuleSetFiles runner", () => {
  it.each([
    {
      name: "a runner module the install holds",
      mechanism: AUDIT,
      moduleExtension: ".js",
      presence: "present",
      asked: "/install/src/infrastructure/engines/walker/runner/runner.js",
    },
    {
      name: "a mechanism whose runner the install lacks",
      mechanism: ESLINT,
      moduleExtension: ".js",
      presence: "absent",
      asked: "/install/src/infrastructure/engines/eslint/runner/runner.js",
    },
    {
      name: "a runner module written with the other extension",
      mechanism: AUDIT,
      moduleExtension: ".ts",
      presence: "absent",
      asked: "/install/src/infrastructure/engines/walker/runner/runner.ts",
    },
  ] as const)("asks the install for $name", ({ mechanism, moduleExtension, presence, asked }) => {
    const installRoot = POSIX_PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const fileExists = vi.fn<FileTextPort["exists"]>().mockReturnValue(presence);
    const ruleSetFiles = createRuleSetFiles({
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: fileExists,
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: POSIX_PATH,
    });

    const held = ruleSetFiles.runner({
      installRoot: installRoot.value,
      mechanism,
      moduleExtension,
    });

    expect({ held, asked: fileExists.mock.calls }).toEqual({
      held: presence,
      asked: [[{ path: asked }]],
    });
  });
});
