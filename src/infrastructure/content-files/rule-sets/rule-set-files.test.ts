import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseId } from "../../../domain/rule-set/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/create-discipline-id.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { DisciplineFile } from "../../../domain/rule-set/rule-set-types.ts";
import { clauseIdSchema, disciplineIdSchema } from "../../hone-config-file/identifiers.ts";
import { createDefaultFileTextPort } from "../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../node/path-port.ts";
import { createRuleSetFiles } from "./rule-set-files.ts";

const PATH = createDefaultPathPort({});

const RULE_SET_FILES = createRuleSetFiles({ fileText: createDefaultFileTextPort({}), path: PATH });

const AUDIT = "walker";

const ESLINT = "eslint" as const;

const TEAM_ROOT = PATH.join({
  segments: [import.meta.dirname, "team-rule-set", "repo/team-rules"],
});

const INSTALL_ROOT = PATH.join({ segments: [import.meta.dirname, "team-rule-set", "install"] });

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
  it("reads a discipline file present on disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");

    const read = RULE_SET_FILES.discipline({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: tm1.value,
    });

    expect(read).toMatchObject({
      outcome: "ok",
      value: {
        held: "present",
        file: { id: "TM-1", clauses: [{ id: "no-tmp-files", kind: "mechanical" }] },
      },
    });
  });

  it("holds nothing for a discipline file absent from disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");
    const cd99 = createDisciplineId("CD-99");
    assert(cd99.outcome === "ok");

    const read = RULE_SET_FILES.discipline({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: cd99.value,
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { held: "absent" },
    });
  });
});

describe("createRuleSetFiles piece", () => {
  it("reads a piece file present on disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");

    const read = RULE_SET_FILES.piece({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: TM_1,
      mechanism: AUDIT,
    });

    expect(read).toMatchObject({
      outcome: "ok",
      value: {
        held: "present",
        file: { discipline: "TM-1", mechanism: "walker", clauses: [{ clause: "no-tmp-files" }] },
      },
    });
  });

  it("holds nothing for a piece file absent from disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");
    const teamRoot = PATH.resolve({ path: TEAM_ROOT });
    assert(teamRoot.outcome === "ok");

    const read = RULE_SET_FILES.piece({
      ruleSetRoot: teamRoot.value,
      installRoot: installRoot.value,
      discipline: TM_1,
      mechanism: ESLINT,
    });

    expect(read).toEqual({
      outcome: "ok",
      value: { held: "absent" },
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
            "disciplines-file",
            "version-one-names.json",
          ],
        }),
        detail: expect.any(String),
      },
    });
  });
});

describe("createRuleSetFiles runner", () => {
  it("is present for a runner module on disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");

    const read = RULE_SET_FILES.runner({
      installRoot: installRoot.value,
      mechanism: AUDIT,
      moduleExtension: ".js",
    });

    expect(read).toBe("present");
  });

  it("is absent for a mechanism whose runner is not on disk", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");

    const read = RULE_SET_FILES.runner({
      installRoot: installRoot.value,
      mechanism: ESLINT,
      moduleExtension: ".js",
    });

    expect(read).toBe("absent");
  });

  it("is absent for a runner module written with the other extension", () => {
    const installRoot = PATH.resolve({ path: INSTALL_ROOT });
    assert(installRoot.outcome === "ok");

    const read = RULE_SET_FILES.runner({
      installRoot: installRoot.value,
      mechanism: AUDIT,
      moduleExtension: ".ts",
    });

    expect(read).toBe("absent");
  });
});
