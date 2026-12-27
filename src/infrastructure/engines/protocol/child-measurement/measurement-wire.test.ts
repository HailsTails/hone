import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRun } from "../../../../application/ports/engine/engine-run.ts";
import type { ReplyPort } from "../../../../application/ports/host/reply-port.ts";
import type { RequestPort } from "../../../../application/ports/host/request-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import {
  createMeasurementArguments,
  createMeasurementInput,
  decodeMeasuredRuns,
  type MeasureEngines,
  runEnginesMeasurement,
} from "./measurement-wire.ts";

describe("createMeasurementArguments", () => {
  it("passes the install root and the repository root", () => {
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;

    const measured = createMeasurementArguments({
      installRoot,
      repoRoot,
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
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["src/a.ts", "hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, declarations] = paths.value;
    const check = "claimed-type#non-null-assertions";
    const measuredRun: NamedEngineRun = {
      mechanism: "eslint",
      coverableKinds: ["inline-disable"],
      projection: "current",
      ...NOTHING_FOUND,
      nativeExceptions: [{ ruleSet: "hone", kind: "config-override", check, file: source }],
      measured: [{ check, file: source, ruleSet: "hone" }],
      coverage: {
        kind: "scoped",
        candidateFiles: [source, declarations],
        inapplicable: [{ check, file: declarations, ruleSet: "hone" }],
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
            installRoot,
            repoRoot,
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
    { name: "a root is not absolute", arguments: ["/install", "repo"] },
    { name: "a third argument follows the roots", arguments: ["/install", "/repo", "origin/main"] },
  ])(
    "replies with invalid arguments as the run's load failure, and measures nothing, when $name",
    async (given) => {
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
              text: expect.stringMatching(
                /^\{"outcome":"not-loaded","failure":\{"context":"shared","failure":\{"kind":"arguments-invalid","detail":".+"\}\}\}$/,
              ),
            },
          ],
        ],
      });
    },
  );
});

describe("runEnginesMeasurement over a tree that does not parse", () => {
  it.each([
    { name: "it is not JSON", input: "" },
    {
      name: "it is no tree",
      input: '{"tracked":["../outside.ts"],"unchecked":[],"declaredConfigRoots":[]}',
    },
  ])("replies with invalid arguments, and measures nothing, when $name", async ({ input }) => {
    const measure = vi.fn<MeasureEngines>();
    const request: RequestPort = { read: vi.fn<RequestPort["read"]>().mockReturnValue(input) };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runEnginesMeasurement({
      process: ROOT_PROCESS,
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
            text: expect.stringMatching(
              /^\{"outcome":"not-loaded","failure":\{"context":"shared","failure":\{"kind":"arguments-invalid","detail":".+"\}\}\}$/,
            ),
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
        '{"outcome":"not-loaded","failure":{"context":"shared","failure":{"kind":"upgrade-needed","path":"disciplines.json","outdated":"version-one-file"}}}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
    });
  });

  it("fails as an unexpected error when a run carries a failed result in place of its report", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply:
        '{"outcome":"measured","runs":[{"mechanism":"eslint","coverableKinds":[],"report":{"outcome":"failed","error":{"kind":"team-config-unloadable","detail":{"kind":"parser-text","parser":"eslint","text":"eslint.config.mjs threw"}}},"comparedOutputs":[]}]}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: expect.stringMatching(
            /^the measurement reply could not be decoded \(exit status 0\): .+; error output: $/s,
          ),
        },
      },
    });
  });

  it("fails as an unexpected error naming the exit status and error output when the reply is not JSON", () => {
    const runs = decodeMeasuredRuns({
      status: 1,
      stderr: "TypeError: boom",
      reply: "",
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: expect.stringMatching(
            /^the measurement reply could not be decoded \(exit status 1\): .+; error output: TypeError: boom$/,
          ),
        },
      },
    });
  });

  it("fails as an unexpected error when the reply is JSON but no measurement reply", () => {
    const runs = decodeMeasuredRuns({
      status: 0,
      stderr: "",
      reply: '{"outcome":"finished"}',
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: expect.stringMatching(
            /^the measurement reply could not be decoded \(exit status 0\): .+; error output: $/s,
          ),
        },
      },
    });
  });
});
