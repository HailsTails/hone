import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { CheckContent, Symptom } from "../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { createPathPort } from "../node/path-port.ts";
import { createEngineBindingsRepository } from "./piece-engines.ts";

const INSTALL = "/install";

const TEAM = "/repo/team-rules";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => INSTALL });

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: "hone",
  name: "date-used-directly",
  title: "Date used directly",
  seen: "A date read.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const createTeamChecks = (request: {
  readonly teamClockSources: ClauseAddress;
  readonly teamTimers: ClauseAddress;
}): readonly CheckContent[] => [
  {
    name: "clock-sources",
    symptom: DATE_USED_DIRECTLY,
    page: "date-used-directly/clock-sources.md",
    forms: [],
    findingSpecifics: [],
    clause: request.teamClockSources,
  },
  {
    name: "timers",
    symptom: DATE_USED_DIRECTLY,
    page: "date-used-directly/timers.md",
    forms: [],
    findingSpecifics: [],
    clause: request.teamTimers,
  },
];

const CLOCK_WALKER = "/repo/team-rules/engines/walker/date-used-directly/clock-sources/piece.json";
const CLOCK_ESLINT = "/repo/team-rules/engines/eslint/date-used-directly/clock-sources/piece.json";
const PIECE = '{ "version": 2, "anchor": { "kind": "file" }, "settings": {} }';

const PIECE_READ: ReturnType<FileTextPort["read"]> = { outcome: "ok", value: PIECE };

describe("createEngineBindingsRepository", () => {
  it("gives each named check the engines with pieces in registry order, passing over missing pieces", () => {
    const teamClockSources = createClauseAddress("team/CD-17#clock-sources");
    assert(teamClockSources.outcome === "ok");
    const teamTimers = createClauseAddress("team/CD-17#timers");
    assert(teamTimers.outcome === "ok");
    const teamChecks = createTeamChecks({
      teamClockSources: teamClockSources.value,
      teamTimers: teamTimers.value,
    });
    const roots = everyOk({ entries: [INSTALL, TEAM] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [install, team] = roots.value;
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue(PIECE_READ),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const repository = createEngineBindingsRepository({
      fileText,
      path: PATH,
      ruleSetRoot: team,
      installRoot: install,
    });

    const bindings = repository.read({ checks: teamChecks });

    expect(bindings).toEqual({
      outcome: "ok",
      value: new Map([
        ["date-used-directly#clock-sources", [{ name: "walker" }, { name: "eslint" }]],
        ["date-used-directly#timers", [{ name: "walker" }]],
      ]),
    });
    expect(fileText.read).toHaveBeenNthCalledWith(1, { path: CLOCK_WALKER });
    expect(fileText.read).toHaveBeenNthCalledWith(2, {
      path: "/repo/team-rules/engines/walker/date-used-directly/timers/piece.json",
    });
    expect(fileText.read).toHaveBeenNthCalledWith(3, { path: CLOCK_ESLINT });
  });

  it("locates a team's pieces under the team's own rule-set root", () => {
    const teamClockSources = createClauseAddress("team/CD-17#clock-sources");
    assert(teamClockSources.outcome === "ok");
    const teamTimers = createClauseAddress("team/CD-17#timers");
    assert(teamTimers.outcome === "ok");
    const teamChecks = createTeamChecks({
      teamClockSources: teamClockSources.value,
      teamTimers: teamTimers.value,
    });
    const roots = everyOk({ entries: [INSTALL, TEAM] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [install, team] = roots.value;
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue(PIECE_READ),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const repository = createEngineBindingsRepository({
      fileText,
      path: PATH,
      ruleSetRoot: team,
      installRoot: install,
    });

    const bindings = repository.read({ checks: teamChecks });

    expect(bindings).toEqual({
      outcome: "ok",
      value: new Map([["date-used-directly#clock-sources", [{ name: "eslint" }]]]),
    });
    expect(fileText.exists).toHaveBeenNthCalledWith(1, { path: CLOCK_WALKER });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: CLOCK_ESLINT });
  });

  it("gives no bindings and reads no pieces when no named declarations exist", () => {
    const teamClockSources = createClauseAddress("team/CD-17#clock-sources");
    assert(teamClockSources.outcome === "ok");
    const teamTimers = createClauseAddress("team/CD-17#timers");
    assert(teamTimers.outcome === "ok");
    const teamChecks = createTeamChecks({
      teamClockSources: teamClockSources.value,
      teamTimers: teamTimers.value,
    });
    const roots = everyOk({ entries: [INSTALL, TEAM] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [install, team] = roots.value;
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const repository = createEngineBindingsRepository({
      fileText,
      path: PATH,
      ruleSetRoot: team,
      installRoot: install,
    });

    const bindings = repository.read({ checks: teamChecks });

    expect(bindings).toEqual({ outcome: "ok", value: new Map() });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("fails file-malformed naming a piece whose file is not a named declaration", () => {
    const teamClockSources = createClauseAddress("team/CD-17#clock-sources");
    assert(teamClockSources.outcome === "ok");
    const teamTimers = createClauseAddress("team/CD-17#timers");
    assert(teamTimers.outcome === "ok");
    const teamChecks = createTeamChecks({
      teamClockSources: teamClockSources.value,
      teamTimers: teamTimers.value,
    });
    const roots = everyOk({ entries: [INSTALL, TEAM] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [install, team] = roots.value;
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const repository = createEngineBindingsRepository({
      fileText,
      path: PATH,
      ruleSetRoot: team,
      installRoot: install,
    });

    const bindings = repository.read({ checks: teamChecks });

    expect(bindings).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: CLOCK_WALKER,
        detail: "date-used-directly#clock-sources: ✖ Invalid input",
      },
    });
  });

  it("fails file-unreadable with the named declaration path and the read failure", () => {
    const teamClockSources = createClauseAddress("team/CD-17#clock-sources");
    assert(teamClockSources.outcome === "ok");
    const teamTimers = createClauseAddress("team/CD-17#timers");
    assert(teamTimers.outcome === "ok");
    const teamChecks = createTeamChecks({
      teamClockSources: teamClockSources.value,
      teamTimers: teamTimers.value,
    });
    const roots = everyOk({ entries: [INSTALL, TEAM] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [install, team] = roots.value;
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: CLOCK_WALKER, detail: "EACCES" },
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const repository = createEngineBindingsRepository({
      fileText,
      path: PATH,
      ruleSetRoot: team,
      installRoot: install,
    });

    const bindings = repository.read({ checks: teamChecks });

    expect(bindings).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: CLOCK_WALKER,
        detail: "date-used-directly#clock-sources: EACCES",
      },
    });
  });
});
