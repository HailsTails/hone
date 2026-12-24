import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { ExecutionPort } from "../../../node/process/execution-port.ts";
import { createChildEnginesStage } from "./child-measurement.ts";

describe("createChildEnginesStage", () => {
  it("runs the measurement entry over the roots and decodes the reply pipe", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const declarations = createRepoPath("hone.eslint.d.mts");
    assert(declarations.outcome === "ok");
    const packageRoot = createRepoPath("packages/a");
    assert(packageRoot.outcome === "ok");
    const execution: ExecutionPort<"passed-through", "opened"> = {
      run: vi.fn<ExecutionPort<"passed-through", "opened">["run"]>().mockReturnValue({
        outcome: "ok",
        value: {
          status: 0,
          stderr: "",
          reply:
            '{"outcome":"not-loaded","failure":{"context":"shared","failure":{"kind":"config-absent","repo":"/repo"}}}',
        },
      }),
    };
    const engines = createChildEnginesStage({
      execution,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      moduleExtension: ".js",
    });

    const runs = await engines({
      tree: {
        tracked: [source.value, declarations.value],
        unchecked: [],
        declaredConfigRoots: [packageRoot.value],
      },
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
    expect(execution.run).toHaveBeenCalledExactlyOnceWith({
      arguments: ["/install/src/measure-engines.process.js", "/install", "/repo"],
      input:
        '{"tracked":["src/a.ts","hone.eslint.d.mts"],"unchecked":[],"declaredConfigRoots":["packages/a"]}',
    });
  });

  it("fails as an unexpected error when the child does not finish", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const execution: ExecutionPort<"passed-through", "opened"> = {
      run: vi.fn<ExecutionPort<"passed-through", "opened">["run"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "launch-failed",
          detail: "spawn ENOENT",
          stdout: "",
          stderr: "",
          code: "ENOENT",
          signal: undefined,
        },
      }),
    };
    const engines = createChildEnginesStage({
      execution,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      moduleExtension: ".ts",
    });

    const runs = await engines({ tree: { tracked: [], unchecked: [], declaredConfigRoots: [] } });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: "the measurement process did not finish: spawn ENOENT",
        },
      },
    });
  });
});
