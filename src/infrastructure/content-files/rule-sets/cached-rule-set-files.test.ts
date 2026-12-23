import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createClauseId } from "../../../domain/rule-set/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/create-discipline-id.ts";
import type { DisciplineFile } from "../../../domain/rule-set/rule-set-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createCachedRuleSetFiles } from "./cached-rule-set-files.ts";
import type { RuleSetFiles } from "./rule-set-files.ts";

describe("createCachedRuleSetFiles", () => {
  it("reads a rule set's discipline once however often it is asked for", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const discipline = vi.fn<RuleSetFiles["discipline"]>().mockReturnValueOnce({
      outcome: "ok",
      value: { held: "absent" },
    });
    const files = createCachedRuleSetFiles({
      ruleSetFiles: { discipline, piece: vi.fn(), checks: vi.fn(), runner: vi.fn() },
    });
    const request = {
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      discipline: cd14.value,
    };

    const reads = [files.discipline(request), files.discipline(request)];

    expect(reads).toEqual([
      { outcome: "ok", value: { held: "absent" } },
      { outcome: "ok", value: { held: "absent" } },
    ]);
    expect(discipline).toHaveBeenCalledExactlyOnceWith(request);
  });

  it("reads a discipline id once under each rule set root that holds it", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const roots = everyOk({
      entries: ["/install", "/repo/team-rules"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, rules] = roots.value;
    const discipline = vi
      .fn<RuleSetFiles["discipline"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { held: "absent" } })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path: "/repo/team-rules",
          fault: { kind: "path-not-in-repository", file: "unreadable" },
        },
      });
    const files = createCachedRuleSetFiles({
      ruleSetFiles: { discipline, piece: vi.fn(), checks: vi.fn(), runner: vi.fn() },
    });

    const reads = [
      files.discipline({
        ruleSetRoot: installRoot,
        installRoot: installRoot,
        discipline: cd14.value,
      }),
      files.discipline({
        ruleSetRoot: rules,
        installRoot: installRoot,
        discipline: cd14.value,
      }),
    ];

    expect(reads).toEqual([
      { outcome: "ok", value: { held: "absent" } },
      {
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path: "/repo/team-rules",
          fault: { kind: "path-not-in-repository", file: "unreadable" },
        },
      },
    ]);
    expect(discipline).toHaveBeenCalledTimes(2);
  });

  it("reads a discipline's piece once for each mechanism", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const libraryConstruction = createClauseId("library-construction");
    assert(libraryConstruction.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const piece = vi
      .fn<RuleSetFiles["piece"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { held: "absent" } })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path: "/install/eslint",
          fault: { kind: "path-not-in-repository", file: "unreadable" },
        },
      });
    const files = createCachedRuleSetFiles({
      ruleSetFiles: { discipline: vi.fn(), piece, checks: vi.fn(), runner: vi.fn() },
    });
    const discipline: DisciplineFile = {
      version: 1,
      id: cd14.value,
      clauses: [{ kind: "judgement", id: libraryConstruction.value, enforcedBy: "review" }],
    };

    const reads = [
      files.piece({
        ruleSetRoot: installRoot.value,
        installRoot: installRoot.value,
        discipline,
        mechanism: "walker",
      }),
      files.piece({
        ruleSetRoot: installRoot.value,
        installRoot: installRoot.value,
        discipline,
        mechanism: "walker",
      }),
      files.piece({
        ruleSetRoot: installRoot.value,
        installRoot: installRoot.value,
        discipline,
        mechanism: "eslint",
      }),
    ];

    expect(reads).toEqual([
      { outcome: "ok", value: { held: "absent" } },
      { outcome: "ok", value: { held: "absent" } },
      {
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path: "/install/eslint",
          fault: { kind: "path-not-in-repository", file: "unreadable" },
        },
      },
    ]);
    expect(piece).toHaveBeenCalledTimes(2);
  });

  it("asks the rule set files for runners every time", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runner = vi
      .fn<RuleSetFiles["runner"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const files = createCachedRuleSetFiles({
      ruleSetFiles: { discipline: vi.fn(), piece: vi.fn(), checks: vi.fn(), runner },
    });
    const request: Parameters<RuleSetFiles["runner"]>[0] = {
      installRoot: installRoot.value,
      mechanism: "walker",
      moduleExtension: ".ts",
    };

    const runners = [files.runner(request), files.runner(request)];

    expect(runners).toEqual(["present", "absent"]);
  });

  it("asks the rule set files for checks every time", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const checks = vi
      .fn<RuleSetFiles["checks"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/install/names.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      });
    const files = createCachedRuleSetFiles({
      ruleSetFiles: { discipline: vi.fn(), piece: vi.fn(), checks, runner: vi.fn() },
    });
    const request: Parameters<RuleSetFiles["checks"]>[0] = {
      installRoot: installRoot.value,
      clause: {
        ruleSet: "hone",
        discipline: cd14.value,
        clause: classSyntax.value,
      },
    };

    const read = [files.checks(request), files.checks(request)];

    expect(read).toEqual([
      { outcome: "ok", value: [] },
      {
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/install/names.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    ]);
  });
});
