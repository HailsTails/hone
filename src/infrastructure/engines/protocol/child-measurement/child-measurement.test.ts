import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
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
      sessions: { ask, close: vi.fn() },
      fileText: { read: vi.fn<FileTextPort["read"]>() },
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
            modules: new Map(),
            text: '{"tracked":[],"unchecked":[],"declaredConfigRoots":["packages/a"]}',
          },
        ],
      ],
    });
  });

  it("hands the session the text of every file it can read, tracked or unchecked, apart from Hone's own records", async () => {
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const tracked = everyOk({
      entries: ["src/a.ts", "README.md", "gone.cjs", "hone-records/debt/held.json"] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");
    const unchecked = everyOk({
      entries: ["config/hone.eslint.mjs", "config/rules.yaml"] as const,
      resolve: createRepoPath,
    });
    assert(unchecked.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "export const a = 1;\n" })
      .mockReturnValueOnce({ outcome: "ok", value: "# Shop\n" })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/gone.cjs", detail: "ENOENT" },
      })
      .mockReturnValueOnce({ outcome: "ok", value: "export default readRules();\n" })
      .mockReturnValueOnce({ outcome: "ok", value: "rules: []\n" });
    const ask = vi.fn<MeasurementSessions["ask"]>().mockResolvedValue({
      outcome: "failed",
      error: { detail: "closed", stderr: "" },
    });
    const engines = createChildEnginesStage({
      sessions: { ask, close: vi.fn() },
      fileText: { read },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot,
      repoRoot,
      moduleExtension: ".js",
    });

    await engines({
      tree: { tracked: tracked.value, unchecked: unchecked.value, declaredConfigRoots: [] },
    });

    const [[{ modules }]] = ask.mock.calls;
    expect({ read: read.mock.calls, modules }).toEqual({
      read: [
        [{ path: "/repo/src/a.ts" }],
        [{ path: "/repo/README.md" }],
        [{ path: "/repo/gone.cjs" }],
        [{ path: "/repo/config/hone.eslint.mjs" }],
        [{ path: "/repo/config/rules.yaml" }],
      ],
      modules: new Map([
        ["src/a.ts", "export const a = 1;\n"],
        ["README.md", "# Shop\n"],
        ["config/hone.eslint.mjs", "export default readRules();\n"],
        ["config/rules.yaml", "rules: []\n"],
      ]),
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
        close: vi.fn(),
      },
      fileText: { read: vi.fn<FileTextPort["read"]>() },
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

  it.each([
    { file: "config.js" },
    { file: "config.mjs" },
    { file: "config.cjs" },
    { file: "config.ts" },
    { file: "config.mts" },
    { file: "config.cts" },
  ] as const)("reads $file as a module the session may have loaded", async ({ file }) => {
    const roots = everyOk({ entries: ["/install", "/repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const tracked = createRepoPath(file);
    assert(tracked.outcome === "ok");
    const ask = vi.fn<MeasurementSessions["ask"]>().mockResolvedValue({
      outcome: "failed",
      error: { detail: "closed", stderr: "" },
    });
    const engines = createChildEnginesStage({
      sessions: { ask, close: vi.fn() },
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "text" }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot,
      repoRoot,
      moduleExtension: ".js",
    });

    await engines({ tree: { tracked: [tracked.value], unchecked: [], declaredConfigRoots: [] } });

    const [[{ modules }]] = ask.mock.calls;
    expect(modules).toEqual(new Map([[file, "text"]]));
  });
});
