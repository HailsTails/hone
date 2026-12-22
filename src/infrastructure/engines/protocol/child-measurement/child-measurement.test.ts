import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createChildEnginesStage } from "./child-measurement.ts";
import type { MeasurementSessions } from "./measurement-sessions.ts";

describe("createChildEnginesStage", () => {
  it("asks the session for the measurement entry over the roots and the tree, and decodes its reply", async () => {
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const packageRoot = createRepoPath("packages/a");
    assert(packageRoot.outcome === "ok");
    const ask = vi.fn<MeasurementSessions["ask"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        reply:
          '{"outcome":"not-loaded","failure":{"context":"shared","failure":{"kind":"config-absent","repo":"/repo"}}}',
        stderr: "",
      },
    });
    const engines = createChildEnginesStage({
      sessions: { ask },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot,
      repoRoot,
      moduleExtension: ".js",
    });

    const runs = await engines({
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [packageRoot.value] },
    });

    expect({ runs, asked: ask.mock.calls }).toEqual({
      runs: {
        outcome: "failed",
        error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      },
      asked: [
        [
          {
            arguments: ["/install/src/measure-engines.process.js", "/install", "/repo"],
            repoRoot: "/repo",
            text: '{"tracked":[],"unchecked":[],"declaredConfigRoots":["packages/a"]}',
          },
        ],
      ],
    });
  });

  it("fails as an unexpected error, with the error output, when the session does not answer", async () => {
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const engines = createChildEnginesStage({
      sessions: {
        ask: vi.fn<MeasurementSessions["ask"]>().mockResolvedValue({
          outcome: "failed",
          error: { detail: "spawn ENOENT", stderr: "TypeError: boom" },
        }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot,
      repoRoot,
      moduleExtension: ".ts",
    });

    const runs = await engines({ tree: { tracked: [], unchecked: [], declaredConfigRoots: [] } });

    expect(runs).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: expect.stringMatching(/spawn ENOENT[\s\S]*TypeError: boom/),
        },
      },
    });
  });
});
