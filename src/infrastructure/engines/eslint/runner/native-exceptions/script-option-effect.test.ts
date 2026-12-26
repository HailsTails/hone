import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { ConfigFileSearch, EslintPort, QueryInstance } from "../toolchain/eslint-instance.ts";
import type { OptionEffect, ScriptOption } from "./package-script-scanner.ts";
import { scriptOptionJudge } from "./script-option-effect.ts";

const REPO_ROOT = "/repo";
const JUDGED_PATHS = [
  "package.json",
  "packages/a/package.json",
  "src/a.ts",
  "packages/a/src/b.ts",
  "tools/package.json",
] as const;
const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const createJudgedPaths = ([
  rootPackage,
  nestedPackage,
  rootFile,
  nestedFile,
  toolsPackage,
]: readonly RepoPath[]) => ({ rootPackage, nestedPackage, rootFile, nestedFile, toolsPackage });

const createScriptOption = (request: {
  readonly location: RepoPath;
  readonly effect: OptionEffect;
}): ScriptOption => ({
  ...request,
  settlement: { kind: "settled" },
  command: "eslint",
  exceptions: [],
});

const createFoundSearch = (path: string): ConfigFileSearch => ({ kind: "found", path });

const NO_CONFIG: ConfigFileSearch = { kind: "none" };

const createQuery = (search: ConfigFileSearch): Pick<QueryInstance, "configFileOf"> => ({
  configFileOf: vi.fn<QueryInstance["configFileOf"]>().mockResolvedValue(search),
});

const createJudge = (request: {
  readonly query: Pick<QueryInstance, "configFileOf">;
  readonly ignoredByPatterns: EslintPort["ignoredByPatterns"];
  readonly checked: readonly RepoPath[];
  readonly repoRoot: AbsolutePath;
}) =>
  scriptOptionJudge({
    query: request.query,
    eslint: { ignoredByPatterns: request.ignoredByPatterns },
    path: PATH,
    repoRoot: request.repoRoot,
    checked: request.checked,
  });

describe("scriptOptionJudge, an option that always weakens the run", () => {
  it("weakens without asking ESLint anything", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const ignoredByPatterns = vi.fn<EslintPort["ignoredByPatterns"]>();
    const judge = createJudge({
      ignoredByPatterns,
      query: createQuery(NO_CONFIG),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({ location: paths.rootPackage, effect: { kind: "weakens" } }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
    expect(ignoredByPatterns).not.toHaveBeenCalled();
  });
});

describe("scriptOptionJudge, what is not positively settled", () => {
  it.each<OptionEffect>([
    { kind: "names-config", config: "eslint.config.mjs" },
    { kind: "ignores-pattern", pattern: "legacy/**" },
  ])(
    "weakens $kind when a value or target is not resolved, without asking ESLint anything",
    async (effect) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const paths = createJudgedPaths(built.value);
      const configFileOf = vi
        .fn<QueryInstance["configFileOf"]>()
        .mockResolvedValue(createFoundSearch("/repo/eslint.config.mjs"));
      const query = { configFileOf };
      const ignoredByPatterns = vi.fn<EslintPort["ignoredByPatterns"]>();
      const judge = createJudge({
        query,
        ignoredByPatterns,
        checked: [paths.rootFile, paths.nestedFile],
        repoRoot: repoRoot.value,
      });

      const judged = await judge({
        option: {
          ...createScriptOption({ location: paths.rootPackage, effect }),
          settlement: { kind: "unresolved" },
        },
      });

      expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
      expect({
        configs: configFileOf.mock.calls,
        ignores: ignoredByPatterns.mock.calls,
      }).toEqual({ configs: [], ignores: [] });
    },
  );

  it.each([
    {
      effect: { kind: "names-config", config: "eslint.config.mjs" },
      reason: { kind: "after-another-command", invocation: "eslint ." },
    },
    {
      effect: { kind: "ignores-pattern", pattern: "legacy/**" },
      reason: { kind: "wrapped", wrapper: "env" },
    },
  ] as const)(
    "reports $effect.kind as not judged, for the reason eslint is not run plainly, without asking ESLint anything",
    async ({ effect, reason }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const paths = createJudgedPaths(built.value);
      const configFileOf = vi
        .fn<QueryInstance["configFileOf"]>()
        .mockResolvedValue(createFoundSearch("/repo/eslint.config.mjs"));
      const query = { configFileOf };
      const ignoredByPatterns = vi.fn<EslintPort["ignoredByPatterns"]>();
      const judge = createJudge({
        query,
        ignoredByPatterns,
        checked: [paths.rootFile, paths.nestedFile],
        repoRoot: repoRoot.value,
      });

      const judged = await judge({
        option: {
          ...createScriptOption({ location: paths.rootPackage, effect }),
          settlement: { kind: "not-plain", reason },
        },
      });

      expect(judged).toEqual({ outcome: "ok", value: { kind: "not-plain", reason } });
      expect({
        configs: configFileOf.mock.calls,
        ignores: ignoredByPatterns.mock.calls,
      }).toEqual({ configs: [], ignores: [] });
    },
  );

  it("weakens an option that always weakens even when eslint is not run plainly", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const judge = createJudge({
      query: createQuery(NO_CONFIG),
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: {
        ...createScriptOption({ location: paths.rootPackage, effect: { kind: "weakens" } }),
        settlement: { kind: "not-plain", reason: { kind: "wrapped", wrapper: "env" } },
      },
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });

  it.each<OptionEffect>([
    { kind: "names-config", config: "eslint.config.mjs" },
    { kind: "ignores-pattern", pattern: "legacy/**" },
  ])("weakens $kind when no checked file is under the script's folder", async (effect) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const judge = createJudge({
      query: createQuery(createFoundSearch("/repo/tools/eslint.config.mjs")),
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({ location: paths.toolsPackage, effect }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });
});

describe("scriptOptionJudge, a config option", () => {
  it("weakens nothing when it names, from the script's folder, the config the team's ESLint finds for every checked file there", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const configFileOf = vi
      .fn<QueryInstance["configFileOf"]>()
      .mockResolvedValue(createFoundSearch("/repo/packages/a/eslint.config.mjs"));
    const query = { configFileOf };
    const judge = createJudge({
      query,
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.nestedPackage,
        effect: { kind: "names-config", config: "eslint.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens-nothing" } });
    expect(configFileOf.mock.calls).toEqual([[{ file: paths.nestedFile }]]);
  });

  it("weakens nothing when it names the root config by a path that climbs out of the script's folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const query = createQuery(createFoundSearch("/repo/eslint.config.mjs"));
    const judge = createJudge({
      query,
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.nestedPackage,
        effect: { kind: "names-config", config: "../../eslint.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens-nothing" } });
  });

  it("weakens when any checked file in the script's folder is governed by another config", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const query = {
      configFileOf: vi
        .fn<QueryInstance["configFileOf"]>()
        .mockResolvedValueOnce(createFoundSearch("/repo/eslint.config.mjs"))
        .mockResolvedValueOnce(createFoundSearch("/repo/packages/a/eslint.config.mjs")),
    };
    const judge = createJudge({
      query,
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "names-config", config: "eslint.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });

  it("weakens when it names a config other than the one the team's ESLint finds", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const query = createQuery(createFoundSearch("/repo/eslint.config.mjs"));
    const judge = createJudge({
      query,
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "names-config", config: "alt.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });

  it("weakens when no config is found for a checked file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const judge = createJudge({
      query: createQuery(NO_CONFIG),
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "names-config", config: "eslint.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });

  it("weakens when it names a path outside the repository", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const judge = createJudge({
      query: createQuery(NO_CONFIG),
      ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "names-config", config: "../shared/eslint.config.mjs" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });
});

describe("scriptOptionJudge, an ignore pattern", () => {
  it("weakens nothing when ESLint, from the script's folder, ignores no checked file there by that pattern", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const ignoredByPatterns = vi
      .fn<EslintPort["ignoredByPatterns"]>()
      .mockResolvedValue({ outcome: "ok", value: ["checked"] });
    const judge = createJudge({
      ignoredByPatterns,
      query: createQuery(NO_CONFIG),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.nestedPackage,
        effect: { kind: "ignores-pattern", pattern: "dist/**" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens-nothing" } });
    expect(ignoredByPatterns.mock.calls).toEqual([
      [{ cwd: "/repo/packages/a", patterns: ["dist/**"], paths: ["src/b.ts"] }],
    ]);
  });

  it("weakens when ESLint ignores a checked file by that pattern", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const ignoredByPatterns = vi
      .fn<EslintPort["ignoredByPatterns"]>()
      .mockResolvedValue({ outcome: "ok", value: ["checked", "ignored"] });
    const judge = createJudge({
      ignoredByPatterns,
      query: createQuery(NO_CONFIG),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "ignores-pattern", pattern: "packages/**" },
      }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "weakens" } });
  });

  it("passes ESLint's failure on the pattern through", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({ entries: JUDGED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const paths = createJudgedPaths(built.value);
    const ignoredByPatterns = vi.fn<EslintPort["ignoredByPatterns"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "Invalid pattern" } },
    });
    const judge = createJudge({
      ignoredByPatterns,
      query: createQuery(NO_CONFIG),
      checked: [paths.rootFile, paths.nestedFile],
      repoRoot: repoRoot.value,
    });

    const judged = await judge({
      option: createScriptOption({
        location: paths.rootPackage,
        effect: { kind: "ignores-pattern", pattern: "[" },
      }),
    });

    expect(judged).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "Invalid pattern" } },
    });
  });
});
