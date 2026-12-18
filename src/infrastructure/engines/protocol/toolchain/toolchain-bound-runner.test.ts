import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type {
  ProjectionRequest,
  RunRequest,
} from "../../../../application/ports/engine/runner-module.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { ProjectedFile } from "../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../domain/runner/runner-module-types.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import type { NamedChecksRunReport, NamedChecksRunner } from "../checks/checks-runner-types.ts";
import type { EmbeddedRunner } from "../embedded/embedded-runner-module-schema.ts";
import type { StandaloneRunner } from "../runner-module/runner-module-schema.ts";
import {
  toolchainBoundNamedChecksRunner,
  toolchainBoundEmbeddedRunner,
  toolchainBoundStandaloneRunner,
} from "./toolchain-bound-runner.ts";

const LOADED: Result<string, RunnerFailure> = {
  outcome: "ok",
  value: "loaded-toolchain",
};

const UNAVAILABLE: Result<string, RunnerFailure> = {
  outcome: "failed",
  error: {
    kind: "toolchain-unavailable",
    peers: [
      {
        packageName: "eslint",
        peer: "optional",
        supported: "^9.39.5 || ^10.15.0",
        found: "not installed",
      },
    ],
  },
};

const REPO = "/repo";

const INSTALL_ROOT = "/install";

const createClause = (request: {
  readonly classSyntax: ClauseAddress;
  readonly edition: Edition;
}): RunnerClause => ({
  address: request.classSyntax,
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: "/install/mechanisms/eslint/CD-14",
  clauseSettings: {},
  settings: {},
  edition: request.edition,
});

const createStandaloneRunner = (): StandaloneRunner => ({
  exceptionPath: "standalone",
  run: vi
    .fn<StandaloneRunner["run"]>()
    .mockResolvedValue({ outcome: "ok", value: { hits: [], nativeExceptions: [] } }),
  conform: vi.fn<StandaloneRunner["conform"]>().mockResolvedValue({ outcome: "ok", value: [] }),
});

const createEmbeddedRunner = (written: RepoPath): EmbeddedRunner => ({
  exceptionPath: "embedded",
  projectedKinds: ["config-override"],
  run: vi.fn<EmbeddedRunner["run"]>().mockResolvedValue({
    outcome: "ok",
    value: { hits: [], nativeExceptions: [], projection: "current", slices: [] },
  }),
  conform: vi.fn<EmbeddedRunner["conform"]>().mockResolvedValue({ outcome: "ok", value: [] }),
  project: vi.fn<EmbeddedRunner["project"]>().mockResolvedValue({
    outcome: "ok",
    value: [{ path: written, effect: "written" }],
  }),
});

describe("toolchainBoundStandaloneRunner", () => {
  it("builds the runner once from the loaded toolchain and delegates every run and conform to it", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClause({ classSyntax: classSyntax.value, edition: firstEdition.value });
    const run: RunRequest = {
      repoRoot,
      installRoot,
      files: [],
      trackedPaths: [],
      clauses: [clause],
    };
    const inner = createStandaloneRunner();
    const runnerOf = vi.fn<(toolchain: string) => StandaloneRunner>().mockReturnValue(inner);
    const bound = toolchainBoundStandaloneRunner({ toolchain: Promise.resolve(LOADED), runnerOf });

    await bound.run(run);
    await bound.run(run);
    await bound.conform({ clause, cases: [] });

    expect({
      exceptionPath: bound.exceptionPath,
      toolchains: runnerOf.mock.calls,
      run: vi.mocked(inner.run).mock.calls,
      conform: vi.mocked(inner.conform).mock.calls,
    }).toEqual({
      exceptionPath: "standalone",
      toolchains: [["loaded-toolchain"]],
      run: [[run], [run]],
      conform: [[{ clause, cases: [] }]],
    });
  });

  it("answers run and conform with the toolchain failure and never builds the runner when the toolchain is unavailable", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClause({ classSyntax: classSyntax.value, edition: firstEdition.value });
    const run: RunRequest = {
      repoRoot,
      installRoot,
      files: [],
      trackedPaths: [],
      clauses: [clause],
    };
    const runnerOf = vi.fn<(toolchain: string) => StandaloneRunner>();
    const bound = toolchainBoundStandaloneRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      runnerOf,
    });

    const ran = await bound.run(run);
    const conformed = await bound.conform({ clause, cases: [] });

    expect({ run: ran, conform: conformed, built: runnerOf.mock.calls.length }).toEqual({
      run: UNAVAILABLE,
      conform: UNAVAILABLE,
      built: 0,
    });
  });
});

describe("toolchainBoundEmbeddedRunner", () => {
  it("declares the projected kinds it is given and delegates run, conform and project to the runner built from the toolchain", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClause({ classSyntax: classSyntax.value, edition: firstEdition.value });
    const run: RunRequest = {
      repoRoot,
      installRoot,
      files: [],
      trackedPaths: [],
      clauses: [clause],
    };
    const projection: ProjectionRequest = {
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [clause],
      records: [],
    };
    const written = createRepoPath("disciplines.eslint.mjs");
    assert(written.outcome === "ok");
    const inner = createEmbeddedRunner(written.value);
    const runnerOf = vi.fn<(toolchain: string) => EmbeddedRunner>().mockReturnValue(inner);

    const bound = toolchainBoundEmbeddedRunner({
      toolchain: Promise.resolve(LOADED),
      projectedKinds: ["config-override"],
      runnerOf,
    });

    const ran = await bound.run({ ...run, declaredConfigRoots: [], records: [] });
    const conformed = await bound.conform({ clause, cases: [] });
    const projected = await bound.project(projection);

    expect({
      exceptionPath: bound.exceptionPath,
      projectedKinds: bound.projectedKinds,
      run: ran,
      conform: conformed,
      project: projected,
      built: runnerOf.mock.calls.length,
    }).toEqual({
      exceptionPath: "embedded",
      projectedKinds: ["config-override"],
      run: {
        outcome: "ok",
        value: { hits: [], nativeExceptions: [], projection: "current", slices: [] },
      },
      conform: { outcome: "ok", value: [] },
      project: { outcome: "ok", value: [{ path: "disciplines.eslint.mjs", effect: "written" }] },
      built: 1,
    });
  });

  it("answers run, conform and project with the toolchain failure when the toolchain is unavailable", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClause({ classSyntax: classSyntax.value, edition: firstEdition.value });
    const run: RunRequest = {
      repoRoot,
      installRoot,
      files: [],
      trackedPaths: [],
      clauses: [clause],
    };
    const projection: ProjectionRequest = {
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [clause],
      records: [],
    };
    const runnerOf = vi.fn<(toolchain: string) => EmbeddedRunner>();
    const bound = toolchainBoundEmbeddedRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      projectedKinds: ["config-override"],
      runnerOf,
    });

    const ran = await bound.run({ ...run, declaredConfigRoots: [], records: [] });
    const conformed = await bound.conform({ clause, cases: [] });
    const projected = await bound.project(projection);

    expect({
      run: ran,
      conform: conformed,
      project: projected,
      built: runnerOf.mock.calls.length,
    }).toEqual({
      run: UNAVAILABLE,
      conform: UNAVAILABLE,
      project: UNAVAILABLE,
      built: 0,
    });
  });
});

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
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const WRITTEN = {
  kind: "write",
  text: "export default [];\n",
} satisfies Omit<ProjectedFile, "file">;

const createChecksRunner = (projected: readonly ProjectedFile[]): NamedChecksRunner => ({
  run: vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({ outcome: "ok", value: CHECKS_REPORT }),
  conform: vi.fn<NamedChecksRunner["conform"]>().mockResolvedValue({ outcome: "ok", value: [] }),
  project: vi
    .fn<NamedChecksRunner["project"]>()
    .mockResolvedValue({ outcome: "ok", value: projected }),
});

describe("toolchainBoundNamedChecksRunner", () => {
  it("declares the file scope and projected kinds it is given and delegates every run to the runner built once from the toolchain", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const inner = createChecksRunner([]);
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>().mockReturnValue(inner);

    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(LOADED),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });
    const request = { ...CHECKS_RUN, repoRoot, installRoot };

    const first = await bound.run(request);
    const second = await bound.run(request);

    expect({
      fileScope: bound.fileScope,
      projectedKinds: bound.projectedKinds,
      first,
      second,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.run).mock.calls,
    }).toEqual({
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      first: { outcome: "ok", value: CHECKS_REPORT },
      second: { outcome: "ok", value: CHECKS_REPORT },
      built: 1,
      delegated: [[request], [request]],
    });
  });

  it("answers run with the toolchain failure and never builds the runner when the toolchain is unavailable", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const runnerOf = vi.fn<(toolchain: string) => NamedChecksRunner>();
    const bound = toolchainBoundNamedChecksRunner({
      toolchain: Promise.resolve(UNAVAILABLE),
      fileScope: "typescript",
      projectedKinds: ["config-override"],
      runnerOf,
    });

    const ran = await bound.run({ ...CHECKS_RUN, repoRoot, installRoot });

    expect({ run: ran, built: runnerOf.mock.calls.length }).toEqual({ run: UNAVAILABLE, built: 0 });
  });

  it("delegates conform to the runner built once, and answers it with the toolchain failure, building nothing, when the toolchain is unavailable", async () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause = createClause({ classSyntax: classSyntax.value, edition: firstEdition.value });
    const binding: CheckBinding = {
      address: "authored-class-or-this#class-syntax",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      checkOptions: { kind: "none" },
      anchor: clause.anchor,
      pieceRoot: "/install/eslint/authored-class-or-this/class-syntax",
      checkSettings: {},
      edition: clause.edition,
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

    const conformed = await bound.conform({ binding, cases: [] });
    const refused = await unavailable.conform({ binding, cases: [] });

    expect({
      conformed,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.conform).mock.calls,
      refused,
      unbuilt: unbuilt.mock.calls.length,
    }).toEqual({
      conformed: { outcome: "ok", value: [] },
      built: 1,
      delegated: [[{ binding, cases: [] }]],
      refused: UNAVAILABLE,
      unbuilt: 0,
    });
  });

  it("delegates project to the runner built once, and answers it with the toolchain failure, building nothing, when the toolchain is unavailable", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL_ROOT] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const written = { ...WRITTEN, file: projectionFile.value };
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
    const request = { ...CHECKS_RUN, repoRoot, installRoot };

    const projected = await bound.project(request);
    const refused = await unavailable.project(request);

    expect({
      projected,
      built: runnerOf.mock.calls.length,
      delegated: vi.mocked(inner.project).mock.calls,
      refused,
      unbuilt: unbuilt.mock.calls.length,
    }).toEqual({
      projected: { outcome: "ok", value: [written] },
      built: 1,
      delegated: [[request]],
      refused: UNAVAILABLE,
      unbuilt: 0,
    });
  });
});
