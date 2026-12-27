import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { ProjectedFile } from "../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import type { NamedChecksRunReport, NamedChecksRunner } from "../checks/checks-runner-types.ts";
import { toolchainBoundNamedChecksRunner } from "./toolchain-bound-runner.ts";

const LOADED: Result<string, RunnerFailures> = {
  outcome: "ok",
  value: "loaded-toolchain",
};

const UNAVAILABLE: Result<string, RunnerFailures> = {
  outcome: "failed",
  error: [
    {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5 || ^10.15.0",
          found: { state: "not-installed" },
        },
      ],
    },
  ],
};

const REPO = "/repo";

const INSTALL_ROOT = "/install";

const CHECKS_RUN = {
  files: [],
  trackedPaths: [],
  bindings: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  uncheckedPaths: [],
} satisfies Omit<NamedEngineRunRequest, "repoRoot" | "installRoot">;

const CHECKS_REPORT: NamedChecksRunReport = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  projection: "current",
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const createChecksRunner = (projected: readonly ProjectedFile[]): NamedChecksRunner => ({
  run: vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({ outcome: "ok", value: CHECKS_REPORT }),
  conform: vi.fn<NamedChecksRunner["conform"]>().mockResolvedValue({ outcome: "ok", value: [] }),
  project: vi
    .fn<NamedChecksRunner["project"]>()
    .mockResolvedValue({ outcome: "ok", value: projected }),
});

describe("toolchainBoundNamedChecksRunner", () => {
  it("declares the file scope and projected kinds it is given and delegates every run to the runner built once from the toolchain", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const inner = createChecksRunner([]);
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>().mockReturnValue(inner);

    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(LOADED),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });
    const request = { ...CHECKS_RUN, repoRoot: repoRoot.value, installRoot: installRoot.value };

    const first = await bound.run(request);
    const second = await bound.run(request);

    const observed = {
      fileScope: bound.fileScope,
      projectedKinds: bound.projectedKinds,
      first,
      second,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.run).mock.calls,
    };

    expect(observed).toEqual({
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      first: { outcome: "ok", value: CHECKS_REPORT },
      second: { outcome: "ok", value: CHECKS_REPORT },
      built: 1,
      delegated: [[request], [request]],
    });
  });

  it("answers run with the toolchain failure and never builds the runner when the toolchain is unavailable", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>();
    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });

    const ran = await bound.run({
      ...CHECKS_RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect({ run: ran, built: runnerOf.mock.calls.length }).toEqual({ run: UNAVAILABLE, built: 0 });
  });

  it("delegates conform to the runner built once, and answers it with the toolchain failure, building nothing, when the toolchain is unavailable", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = {
      address: "authored-class-or-this#class-syntax",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      checkOptions: { kind: "piece" },
      anchor: { kind: "keyword", keyword: "class" },
      pieceRoot: "/install/eslint/authored-class-or-this/class-syntax",
      settingValues: {},
      edition: firstEdition.value,
      settings: {},
    };
    const inner = createChecksRunner([]);
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>().mockReturnValue(inner);
    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(LOADED),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });
    const unbuilt = vi.fn<(toolchain: string) => NamedChecksRunner>();

    const unavailable = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf: unbuilt,
    });

    const conformed = await bound.conform({ bindings: [binding], cases: [] });
    const refused = await unavailable.conform({ bindings: [binding], cases: [] });

    const observed = {
      conformed,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.conform).mock.calls,
      refused,
      unbuilt: unbuilt.mock.calls.length,
    };

    expect(observed).toEqual({
      conformed: { outcome: "ok", value: [] },
      built: 1,
      delegated: [[{ bindings: [binding], cases: [] }]],
      refused: UNAVAILABLE,
      unbuilt: 0,
    });
  });

  it("delegates project to the runner built once, and answers it with the toolchain failure, building nothing, when the toolchain is unavailable", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const written = {
      kind: "write",
      text: "export default [];\n",
      file: projectionFile.value,
    } satisfies ProjectedFile;
    const inner = createChecksRunner([written]);
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>().mockReturnValue(inner);
    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(LOADED),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });
    const unbuilt = vi.fn<(toolchain: string) => NamedChecksRunner>();

    const unavailable = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf: unbuilt,
    });
    const request = { ...CHECKS_RUN, repoRoot: repoRoot.value, installRoot: installRoot.value };

    const projected = await bound.project(request);
    const refused = await unavailable.project(request);

    const observed = {
      projected,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.project).mock.calls,
      refused,
      unbuilt: unbuilt.mock.calls.length,
    };

    expect(observed).toEqual({
      projected: { outcome: "ok", value: [written] },
      built: 1,
      delegated: [[request]],
      refused: UNAVAILABLE,
      unbuilt: 0,
    });
  });
});
