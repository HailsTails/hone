import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRun } from "../../../../application/ports/engine/engine-run.ts";
import type { ReplyPort } from "../../../../application/ports/host/reply-port.ts";
import type { RequestPort } from "../../../../application/ports/host/request-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import {
  createMeasurementArguments,
  createMeasurementInput,
  decodeMeasuredRuns,
  type MeasureEngines,
  runEnginesMeasurement,
} from "./measurement-wire.ts";

describe("createMeasurementArguments", () => {
  it("passes the install root and the repository root", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const measured = createMeasurementArguments({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
    });

    expect(measured).toEqual(["/install", "/repo"]);
  });
});

describe("createMeasurementInput", () => {
  it("writes the tree as JSON", () => {
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const declarations = createRepoPath("hone.eslint.d.mts");
    assert(declarations.outcome === "ok");
    const packageRoot = createRepoPath("packages/a");
    assert(packageRoot.outcome === "ok");

    const input = createMeasurementInput({
      tree: {
        tracked: [source.value, declarations.value],
        unchecked: [],
        declaredConfigRoots: [packageRoot.value],
      },
    });

    expect(input).toBe(
      '{"tracked":["src/a.ts","hone.eslint.d.mts"],"unchecked":[],"declaredConfigRoots":["packages/a"]}',
    );
  });
});

const ROOT_PROCESS = { arguments: ["/install", "/repo"] };

const NOTHING_FOUND = {
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  comparedOutputs: [],
};

describe("runEnginesMeasurement", () => {
  it("measures over the roots and tree it was given, files the repository does not track included, replying with each engine's run", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const declarations = createRepoPath("hone.eslint.d.mts");
    assert(declarations.outcome === "ok");
    const check = "claimed-type#non-null-assertions";
    const measuredRun: NamedEngineRun = {
      mechanism: "eslint",
      coverableKinds: ["inline-disable"],
      projection: "current",
      ...NOTHING_FOUND,
      nativeExceptions: [{ ruleSet: "hone", kind: "config-override", check, file: source.value }],
      measured: [{ check, file: source.value, ruleSet: "hone" }],
      coverage: {
        kind: "scoped",
        candidateFiles: [source.value, declarations.value],
        inapplicable: [{ check, file: declarations.value, ruleSet: "hone" }],
      },
    };
    const measure = vi
      .fn<MeasureEngines>()
      .mockResolvedValue({ outcome: "ok", value: [measuredRun] });
    const request: RequestPort = {
      read: () =>
        '{"tracked":["src/a.ts","hone.eslint.d.mts"],"unchecked":[],"declaredConfigRoots":["packages/a"]}',
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({ process: ROOT_PROCESS, request, reply, measure });

    expect({
      measuring: measure.mock.calls,
      replied: write.mock.calls,
    }).toEqual({
      measuring: [
        [
          {
            installRoot: installRoot.value,
            repoRoot: repoRoot.value,
            tree: {
              tracked: ["src/a.ts", "hone.eslint.d.mts"],
              unchecked: [],
              declaredConfigRoots: ["packages/a"],
            },
          },
        ],
      ],
      replied: [
        [
          {
            text: '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":["inline-disable"],"report":{"projection":"current","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[{"ruleSet":"hone","kind":"config-override","check":"claimed-type#non-null-assertions","file":"src/a.ts"}],"measured":[{"check":"claimed-type#non-null-assertions","file":"src/a.ts","ruleSet":"hone"}]},"comparedOutputs":[]}]}',
          },
        ],
      ],
    });
  });

  it("replies with the run's load failure and its kind", async () => {
    const measure = vi.fn<MeasureEngines>().mockResolvedValue({
      outcome: "failed",
      error: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "team-config-unloadable",
              detail: { kind: "parser-text", parser: "eslint", text: "eslint.config.mjs threw" },
            },
          ],
        },
      },
    });
    const request: RequestPort = {
      read: vi
        .fn<RequestPort["read"]>()
        .mockReturnValue('{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}'),
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({
      process: ROOT_PROCESS,
      request,
      reply,
      measure,
    });

    expect(write.mock.calls).toEqual([
      [
        {
          text: '{"outcome":"not-loaded","failure":{"context":"engines","failure":{"kind":"engine-failed","engine":"eslint","failures":[{"kind":"team-config-unloadable","detail":{"kind":"parser-text","parser":"eslint","text":"eslint.config.mjs threw"}}]}}}',
        },
      ],
    ]);
  });

  it.each([
    {
      name: "a root is not absolute",
      arguments: ["/install", "repo"],
      replied:
        '{"outcome":"not-loaded","failure":{"context":"measurement","failure":{"kind":"measurement-arguments-refused","fields":[{"kind":"field-refused","path":[1],"refusal":{"kind":"text-misformed","form":"absolute-path"}}]}}}',
    },
    {
      name: "a third argument follows the roots",
      arguments: ["/install", "/repo", "origin/main"],
      replied:
        '{"outcome":"not-loaded","failure":{"context":"measurement","failure":{"kind":"measurement-arguments-refused","fields":[{"kind":"field-refused","path":[],"refusal":{"kind":"list-too-long","maximum":2}}]}}}',
    },
  ])("replies with the refused argument, and measures nothing, when $name", async (given) => {
    const measure = vi.fn<MeasureEngines>();
    const request: RequestPort = {
      read: vi
        .fn<RequestPort["read"]>()
        .mockReturnValue('{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}'),
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({
      process: { arguments: given.arguments },
      request,
      reply,
      measure,
    });

    expect({
      measuring: measure.mock.calls,
      replied: write.mock.calls,
    }).toEqual({
      measuring: [],
      replied: [
        [
          {
            text: given.replied,
          },
        ],
      ],
    });
  });
});

describe("runEnginesMeasurement over a tree that does not parse", () => {
  it("replies with the JSON parser's words, and measures nothing, when it is not JSON", async () => {
    const measure = vi.fn<MeasureEngines>();
    const request: RequestPort = { read: vi.fn<RequestPort["read"]>().mockReturnValue("") };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({ process: ROOT_PROCESS, request, reply, measure });

    expect({ measuring: measure.mock.calls, replied: write.mock.calls }).toEqual({
      measuring: [],
      replied: [
        [
          {
            text: expect.stringMatching(
              /^\{"outcome":"not-loaded","failure":\{"context":"measurement","failure":\{"kind":"measurement-tree-unparseable","detail":\{"kind":"parser-text","parser":"json","text":".+"\}\}\}\}$/u,
            ),
          },
        ],
      ],
    });
  });

  it("replies with the refused field, and measures nothing, when it is no tree", async () => {
    const measure = vi.fn<MeasureEngines>();
    const request: RequestPort = {
      read: vi
        .fn<RequestPort["read"]>()
        .mockReturnValue('{"tracked":["../outside.ts"],"unchecked":[],"declaredConfigRoots":[]}'),
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({ process: ROOT_PROCESS, request, reply, measure });

    expect({ measuring: measure.mock.calls, replied: write.mock.calls }).toEqual({
      measuring: [],
      replied: [
        [
          {
            text: '{"outcome":"not-loaded","failure":{"context":"measurement","failure":{"kind":"measurement-tree-refused","fields":[{"kind":"field-refused","path":["tracked",0],"refusal":{"kind":"text-misformed","form":"repo-path"}}]}}}',
          },
        ],
      ],
    });
  });
});

describe("decodeMeasuredRuns", () => {
  it("reads the engine's projection file, compared outputs and measurements", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply:
        '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":["config-override","inline-disable"],"report":{"slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[{"ruleSet":"hone","kind":"config-override","check":"claimed-type#non-null-assertions","file":"src/a.ts"}],"measured":[{"check":"claimed-type#non-null-assertions","file":"src/a.ts","ruleSet":"hone"}],"projection":"out-of-date","projectionFile":"hone.eslint.ts"},"comparedOutputs":["hone.eslint.ts","hone.eslint.d.mts"]}]}',
    });

    expect(runs).toEqual({
      outcome: "ok",
      value: [
        {
          mechanism: "eslint",
          coverableKinds: ["config-override", "inline-disable"],
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          hits: [],
          nativeExceptions: [
            {
              ruleSet: "hone",
              kind: "config-override",
              check: "claimed-type#non-null-assertions",
              file: "src/a.ts",
            },
          ],
          measured: [
            { check: "claimed-type#non-null-assertions", file: "src/a.ts", ruleSet: "hone" },
          ],
          projection: "out-of-date",
          projectionFile: "hone.eslint.ts",
          coverage: { kind: "scope-unavailable" },
          comparedOutputs: ["hone.eslint.ts", "hone.eslint.d.mts"],
        },
      ],
    });
  });

  it("replies with the runs measured, eslint before walker", async () => {
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const eslintRun: NamedEngineRun = {
      mechanism: "eslint",
      coverableKinds: ["inline-disable"],
      projection: "current-with-file",
      projectionFile: projectionFile.value,
      ...NOTHING_FOUND,
      coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
      nativeExceptions: [],
      measured: [],
    };
    const walkerRun: NamedEngineRun = {
      mechanism: "walker",
      coverableKinds: [],
      projection: "none",
      ...NOTHING_FOUND,
      coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
      nativeExceptions: [],
      measured: [
        { check: "claimed-type#non-null-assertions", file: source.value, ruleSet: "hone" },
      ],
    };
    const measure = vi
      .fn<MeasureEngines>()
      .mockResolvedValue({ outcome: "ok", value: [eslintRun, walkerRun] });
    const request: RequestPort = {
      read: vi
        .fn<RequestPort["read"]>()
        .mockReturnValue('{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}'),
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({ process: ROOT_PROCESS, request, reply, measure });

    expect(write.mock.calls).toEqual([
      [
        {
          text: '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":["inline-disable"],"report":{"projection":"current","projectionFile":"hone.eslint.mjs","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[],"measured":[]},"comparedOutputs":[]},{"mechanism":"walker","coverableKinds":[],"report":{"projection":"none","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[],"measured":[{"check":"claimed-type#non-null-assertions","file":"src/a.ts","ruleSet":"hone"}]},"comparedOutputs":[]}]}',
        },
      ],
    ]);
  });

  it("decodes the runs of a reply in the order written, eslint before walker", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply:
        '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":["inline-disable"],"report":{"projection":"current","projectionFile":"hone.eslint.mjs","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[],"measured":[]},"comparedOutputs":[]},{"mechanism":"walker","coverableKinds":[],"report":{"projection":"none","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[],"measured":[{"check":"claimed-type#non-null-assertions","file":"src/a.ts","ruleSet":"hone"}]},"comparedOutputs":[]}]}',
    });

    expect(runs).toEqual({
      outcome: "ok",
      value: [
        {
          mechanism: "eslint",
          coverableKinds: ["inline-disable"],
          projection: "current-with-file",
          projectionFile: "hone.eslint.mjs",
          coverage: { kind: "scope-unavailable" },
          comparedOutputs: [],
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          hits: [],
          nativeExceptions: [],
          measured: [],
        },
        {
          mechanism: "walker",
          coverableKinds: [],
          projection: "none",
          coverage: { kind: "scope-unavailable" },
          comparedOutputs: [],
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          hits: [],
          nativeExceptions: [],
          measured: [
            { check: "claimed-type#non-null-assertions", file: "src/a.ts", ruleSet: "hone" },
          ],
        },
      ],
    });
  });

  it("reads a tsconfig that leaves options off with the rule set of the check it stops", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply:
        '{"outcome":"measured","runs":[{"mechanism":"oxlint","coverableKinds":[],"report":{"projection":"none","slices":[],"unprojectedFolders":[],"misnamedRuleIds":[],"hits":[],"nativeExceptions":[],"measured":[],"withoutTypes":[{"reason":"options-off","check":"condition#one-way","ruleSet":{"name":"acme"},"tsconfig":"web/tsconfig.json","options":["strictNullChecks"],"files":3}]},"comparedOutputs":[]}]}',
    });

    expect(runs).toHaveProperty("value.0.withoutTypes", [
      {
        reason: "options-off",
        check: "condition#one-way",
        ruleSet: { name: "acme" },
        tsconfig: "web/tsconfig.json",
        options: ["strictNullChecks"],
        files: 3,
      },
    ]);
  });

  it("keeps the kind of a load failure that decodes, whatever the exit status", () => {
    const runs = decodeMeasuredRuns({
      status: 2,
      stderr: "warning: slow disk",
      reply:
        '{"outcome":"not-loaded","failure":{"context":"settings","failure":{"kind":"upgrade-needed","path":"disciplines.json","outdated":"version-one-file"}}}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "settings",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
    });
  });

  it("refuses a reply whose run carries a failed result in place of its report", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply:
        '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":[],"report":{"outcome":"failed","error":{"kind":"team-config-unloadable","detail":{"kind":"parser-text","parser":"eslint","text":"eslint.config.mjs threw"}}},"comparedOutputs":[]}]}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "measurement",
        failure: {
          kind: "measurement-reply-refused",
          status: 0,
          stderr: "",
          fields: [
            {
              kind: "field-refused",
              path: ["runs", 0, "report", "projection"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });
  });

  it("carries the exit status and error output of a reply that is not JSON", () => {
    const runs = decodeMeasuredRuns({
      status: 1,
      stderr: "TypeError: boom",
      reply: "",
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "measurement",
        failure: {
          kind: "measurement-reply-unparseable",
          status: 1,
          stderr: "TypeError: boom",
          detail: { kind: "parser-text", parser: "json", text: expect.stringMatching(/\S/u) },
        },
      },
    });
  });

  it("carries the exit status and error output of JSON that is no measurement reply", () => {
    const runs = decodeMeasuredRuns({
      status: 3,
      stderr: "warning: slow disk",
      reply: '{"outcome":"finished"}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "measurement",
        failure: {
          kind: "measurement-reply-refused",
          status: 3,
          stderr: "warning: slow disk",
          fields: [
            {
              kind: "field-refused",
              path: ["outcome"],
              refusal: { kind: "value-not-allowed", allowed: ["measured", "not-loaded"] },
            },
          ],
        },
      },
    });
  });
});
