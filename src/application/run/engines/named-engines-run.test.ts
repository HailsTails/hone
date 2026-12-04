import { describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { editionOf } from "../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { EngineCheck, NamedEngineRun } from "../../ports/engine/engine-run.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import {
  mapEnginesRequestToRunRequest,
  type RunLoadedEngine,
  runLoadedEngine,
  runNamedEngines,
  runProjectedEngines,
} from "./named-engines-run.ts";

const REPO = absoluteRootOf("/repo");
const INSTALL = absoluteRootOf("/install");
const TYPESCRIPT = repoPathOf("src/source.ts");
const MANIFEST = repoPathOf("package.json");
const FIRST_EDITION = editionOf("1");

const CHECK: EngineCheck = {
  name: "named-check",
  symptom: { ruleSet: TOOL_RULE_SET, name: "held-value", title: "Held value" },
  engines: [{ name: "walker" }],
};
const BINDING: CheckBinding = {
  address: "held-value#named-check",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/held-value/named-check",
  settings: { module: "named-check.ts" },
  checkSettings: {},
  edition: FIRST_EDITION,
};
const ESLINT_BINDING: CheckBinding = {
  ...BINDING,
  ruleSet: "hone",
  engine: "eslint",
  checkOptions: { kind: "none" },
};
const EMPTY_RUN: NamedEngineRun = {
  mechanism: "walker",
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

describe("mapEnginesRequestToRunRequest", () => {
  it("judges the TypeScript among the tracked files, leaving the config lookup to the engine when none is declared", () => {
    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: REPO,
      installRoot: INSTALL,
      tree: { tracked: [TYPESCRIPT, MANIFEST], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      checks: [CHECK],
      answered: [],
    });

    expect(mapped).toEqual({
      repoRoot: REPO,
      installRoot: INSTALL,
      files: [TYPESCRIPT],
      trackedPaths: [TYPESCRIPT, MANIFEST],
      checks: [CHECK],
      bindings: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
    });
  });

  it("hands on the declared config lookup", () => {
    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: REPO,
      installRoot: INSTALL,
      tree: { tracked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "declared", value: "nearest-to-file" },
        conventions: {
          testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      checks: [],
      answered: [],
    });

    expect(mapped).toEqual({
      repoRoot: REPO,
      installRoot: INSTALL,
      files: [],
      trackedPaths: [],
      checks: [],
      bindings: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: "nearest-to-file",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
    });
  });

  it("passes on the selected bindings, the declared test files and the declared config roots", () => {
    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: REPO,
      installRoot: INSTALL,
      tree: { tracked: [], declaredConfigRoots: [repoPathOf("packages/app")] },
      settings: {
        selection: { selected: [{ binding: BINDING }] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        },
      },
      checks: [],
      answered: [],
    });

    expect(mapped).toEqual({
      repoRoot: REPO,
      installRoot: INSTALL,
      files: [],
      trackedPaths: [],
      checks: [],
      bindings: [BINDING],
      answered: [],
      declaredConfigRoots: [repoPathOf("packages/app")],
      declaredConfigLookup: undefined,
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
    });
  });
});

describe("runNamedEngines", () => {
  it.each<CheckBinding>([
    BINDING,
    { ...BINDING, ruleSet: "hone", engine: "oxlint", checkOptions: { kind: "none" } },
  ])("loads $engine and runs it over the mapped request", async (binding) => {
    const mechanism = binding.engine;
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism,
        failure: { kind: "tool-failed", detail: "stopped" },
      },
    });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    await runNamedEngines({
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        },
      },
      repoRoot: REPO,
      installRoot: INSTALL,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      engine: { load },
      checks: [CHECK],
      answered: [],
      tree: { tracked: [TYPESCRIPT, MANIFEST], declaredConfigRoots: [] },
    });

    expect(load).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ mechanism }));
    expect(run.mock.calls).toMatchObject([[{ files: [TYPESCRIPT] }]]);
  });

  it("omits the paths every engine writes or removes from all runs", async () => {
    const written = repoPathOf("hone.eslint.ts");
    const removed = repoPathOf("hone.eslint.d.mts");
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failure: { kind: "tool-failed", detail: "stopped" },
      },
    });
    const load = vi
      .fn<NamedEnginePort["load"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { run, project: async () => ({ outcome: "ok", value: [] }) },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: {
          run,
          project: async () => ({
            outcome: "ok",
            value: [
              { kind: "write", file: written, text: "export {};" },
              { kind: "remove", file: removed },
            ],
          }),
        },
      });

    await runNamedEngines({
      settings: {
        selection: {
          selected: [
            { binding: BINDING },
            {
              binding: {
                ...BINDING,
                ruleSet: "hone",
                engine: "eslint",
                checkOptions: { kind: "none" },
              },
            },
          ],
        },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      repoRoot: REPO,
      installRoot: INSTALL,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      engine: { load },
      checks: [CHECK],
      answered: [],
      tree: { tracked: [TYPESCRIPT, written, removed], declaredConfigRoots: [] },
    });

    expect(run.mock.calls).toMatchObject([
      [{ files: [TYPESCRIPT], trackedPaths: [TYPESCRIPT] }],
      [{ files: [TYPESCRIPT], trackedPaths: [TYPESCRIPT] }],
    ]);
  });

  it("returns a failed projection without running any engine", async () => {
    const failure: Awaited<ReturnType<LoadedEngine["project"]>> = {
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failure: { kind: "tool-failed", detail: "stopped" },
      },
    };
    const run = vi.fn<LoadedEngine["run"]>();
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: vi.fn<LoadedEngine["project"]>().mockResolvedValue(failure) },
    });

    const outcome = await runNamedEngines({
      settings: {
        selection: { selected: [{ binding: BINDING }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      repoRoot: REPO,
      installRoot: INSTALL,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      engine: { load },
      checks: [CHECK],
      answered: [],
      tree: { tracked: [TYPESCRIPT], declaredConfigRoots: [] },
    });

    expect(outcome).toEqual(failure);
    expect(run).not.toHaveBeenCalled();
  });

  it("gives back each engine's run", async () => {
    const measured: NamedEngineRun = {
      mechanism: "walker",
      coverableKinds: [],
      projection: "none",
      coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
      comparedOutputs: [],
      slices: [],
      nestedConfigurations: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      hits: [],
      nativeExceptions: [],
      measured: [{ check: "held-value#named-check", file: TYPESCRIPT }],
    };
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        run: vi.fn<LoadedEngine["run"]>().mockResolvedValue({ outcome: "ok", value: measured }),
        project: async () => ({ outcome: "ok", value: [] }),
      },
    });

    const report = await runNamedEngines({
      settings: {
        selection: { selected: [{ binding: BINDING }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        },
      },
      repoRoot: REPO,
      installRoot: INSTALL,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      engine: { load },
      checks: [CHECK],
      answered: [],
      tree: { tracked: [TYPESCRIPT], declaredConfigRoots: [] },
    });

    expect(report).toEqual({ outcome: "ok", value: [measured] });
  });
});

describe("runProjectedEngines", () => {
  it("hands each loaded engine the run without the projection's outputs and stamps those outputs on its measurement", async () => {
    const written = repoPathOf("hone.eslint.mjs");
    const loaded: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>(),
      project: async () => ({
        outcome: "ok",
        value: [{ kind: "write", file: written, text: "export {};" }],
      }),
    };
    const report: NamedEngineRun = { ...EMPTY_RUN, mechanism: "eslint", projection: "current" };
    const runEngine = vi.fn<RunLoadedEngine>().mockResolvedValue({
      outcome: "ok",
      value: { report, unappliedSlices: [repoPathOf("packages/a")] },
    });

    const measured = await runProjectedEngines({
      settings: {
        selection: { selected: [{ binding: ESLINT_BINDING }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      repoRoot: REPO,
      installRoot: INSTALL,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      engine: {
        load: vi.fn<NamedEnginePort["load"]>().mockResolvedValue({ outcome: "ok", value: loaded }),
      },
      checks: [CHECK],
      answered: [],
      tree: { tracked: [TYPESCRIPT, written], declaredConfigRoots: [] },
      runEngine,
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: [
        {
          report: { ...report, comparedOutputs: [written] },
          unappliedSlices: [repoPathOf("packages/a")],
        },
      ],
    });
    expect(runEngine).toHaveBeenCalledExactlyOnceWith({
      mechanism: "eslint",
      engine: loaded,
      run: {
        repoRoot: REPO,
        installRoot: INSTALL,
        files: [TYPESCRIPT],
        trackedPaths: [TYPESCRIPT],
        checks: [CHECK],
        bindings: [ESLINT_BINDING],
        answered: [],
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      },
    });
  });
});

describe("runLoadedEngine", () => {
  it("measures the engine's run with no unapplied slices", async () => {
    const engine: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>().mockResolvedValue({ outcome: "ok", value: EMPTY_RUN }),
      project: vi.fn<LoadedEngine["project"]>(),
    };
    const run = mapEnginesRequestToRunRequest({
      repoRoot: REPO,
      installRoot: INSTALL,
      tree: { tracked: [TYPESCRIPT], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        },
      },
      checks: [],
      answered: [],
    });

    const measured = await runLoadedEngine({ mechanism: "walker", engine, run });

    expect(measured).toEqual({ outcome: "ok", value: { report: EMPTY_RUN, unappliedSlices: [] } });
  });
});
