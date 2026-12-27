import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { eslintPluginModuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { Rule } from "../toolchain/eslint-instance.ts";
import type { EslintPort } from "./eslint-port.ts";
import { type CreateEslint, type EslintSurface } from "./eslint-surface.ts";
import type { LintedFile } from "./linted-file.ts";
import { createEslintPort, createGovernanceConfig } from "./surface-port.ts";

const CLASS_LISTENER = "ClassDeclaration";

const FUNCTION_LISTENER = "FunctionDeclaration";

const classAndFunctionPlugin = eslintPluginModuleSchema.parse({
  default: {
    rules: {
      "no-class": {
        meta: { type: "problem", messages: { found: "class authored" } },
        create: (context: Rule.RuleContext) => ({
          [CLASS_LISTENER]: (node: Rule.Node) => context.report({ node, messageId: "found" }),
        }),
      },
      "no-function": {
        meta: { type: "problem", messages: { found: "function declared" } },
        create: (context: Rule.RuleContext) => ({
          [FUNCTION_LISTENER]: (node: Rule.Node) => context.report({ node, messageId: "found" }),
        }),
      },
    },
  },
}).default;

const tmpFilePlugin = eslintPluginModuleSchema.parse({
  default: {
    rules: {
      "no-tmp": { meta: { type: "problem" }, create: () => ({}) },
    },
  },
}).default;

const REPO_ROOT = "/repo";

const conformanceRoot = absolutePathSchema.parse(
  `${import.meta.dirname}/../../authored-class-or-this/class-keyword`,
);
const FILE_A = "src/a.ts";
const FILE_B = "src/b.ts";

const classCase = {
  name: "class",
  source: "const a = 1;\nclass A {}\n",
  expectedLines: [2],
};

const lintedA: LintedFile = {
  filePath: "/repo/src/a.ts",
  messages: [{ ruleId: "cd/no-class", line: 2, column: 1, message: "class authored" }],
};

const idleSurface: EslintSurface = {
  isPathIgnored: vi.fn<EslintSurface["isPathIgnored"]>().mockResolvedValue(false),
  calculateConfigForFile: vi
    .fn<EslintSurface["calculateConfigForFile"]>()
    .mockResolvedValue(undefined),
  lintFiles: vi.fn<EslintSurface["lintFiles"]>().mockResolvedValue([]),
  lintText: vi.fn<EslintSurface["lintText"]>().mockResolvedValue([]),
  findConfigFile: vi.fn<EslintSurface["findConfigFile"]>().mockResolvedValue(undefined),
};

const HONE_CORE_PLUGIN = {
  rules: {
    "inline-config": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          "inline-disable": "{{text}}",
          "inline-enable": "{{text}}",
          "inline-rule-config": "{{text}}",
          "inline-config-unreadable": "inline configuration comments could not be read",
        },
      },
      create: expect.any(Function),
    },
  },
};

const createPort = (request: { readonly createEslint: CreateEslint }): EslintPort =>
  createEslintPort({
    toolchain: {
      eslintVersion: "10.15.0",
      boundary: {
        nearestLookup: { flags: [] },
        declarationText: "export default [];",
      },
      createEslint: request.createEslint,
    },
    reusedRuleSources: {
      readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
      read: vi.fn<ReusedRuleSourcesPort["read"]>(),
    },
  });

describe("createEslintPort", () => {
  it("hands on the reused rule sources it is given for pieces", () => {
    const reusedRuleSources: ReusedRuleSourcesPort = {
      readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
      read: vi.fn<ReusedRuleSourcesPort["read"]>(),
    };

    const port = createEslintPort({
      toolchain: {
        eslintVersion: "10.15.0",
        boundary: {
          nearestLookup: { flags: [] },
          declarationText: "export default [];",
        },
        createEslint: vi.fn<CreateEslint>(),
      },
      reusedRuleSources,
    });

    expect(port.reusedRuleSources).toBe(reusedRuleSources);
  });
});

describe("createGovernanceConfig", () => {
  it("builds one block for TypeScript files", () => {
    const config = createGovernanceConfig({
      plugins: { cd: classAndFunctionPlugin },
      rules: [{ ruleId: "cd/no-class", options: [] }],
    });

    expect(config).toEqual({
      files: ["**/*.{ts,tsx,mts,cts}"],
      plugins: { cd: classAndFunctionPlugin, "hone-core": HONE_CORE_PLUGIN },
      rules: { "cd/no-class": "error", "hone-core/inline-config": "error" },
    });
  });

  it("sets each selected rule id and the inline-config rule to error, with no options", () => {
    const rules = createGovernanceConfig({
      plugins: { cd: classAndFunctionPlugin, pd: tmpFilePlugin },
      rules: [
        { ruleId: "cd/no-class", options: [] },
        { ruleId: "pd/no-tmp", options: [] },
      ],
    }).rules;

    expect(rules).toEqual({
      "cd/no-class": "error",
      "pd/no-tmp": "error",
      "hone-core/inline-config": "error",
    });
  });

  it("sets a selected rule with options to an error entry followed by those options", () => {
    const rules = createGovernanceConfig({
      plugins: { cd: classAndFunctionPlugin },
      rules: [{ ruleId: "cd/no-class", options: [{ max: 2 }] }],
    }).rules;

    expect(rules).toEqual({
      "cd/no-class": ["error", { max: 2 }],
      "hone-core/inline-config": "error",
    });
  });

  it("registers each plugin under its namespace beside the hone-core plugin carrying inline-config", () => {
    const plugins = createGovernanceConfig({
      plugins: { cd: classAndFunctionPlugin, pd: tmpFilePlugin },
      rules: [
        { ruleId: "cd/no-class", options: [] },
        { ruleId: "pd/no-tmp", options: [] },
      ],
    }).plugins;

    expect(plugins).toEqual({
      cd: classAndFunctionPlugin,
      pd: tmpFilePlugin,
      "hone-core": HONE_CORE_PLUGIN,
    });
  });
});

describe("createQueryInstance", () => {
  it("builds ESLint on the team's own configuration, with the repository root as its only option", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const createEslint = vi.fn<CreateEslint>().mockReturnValue(idleSurface);

    await createPort({ createEslint })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: [] });

    expect(createEslint).toHaveBeenCalledWith({ options: { cwd: "/repo" } });
  });

  it("builds ESLint once for every query of one instance", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const createEslint = vi.fn<CreateEslint>().mockReturnValue(idleSurface);
    const queryInstance = createPort({ createEslint }).createQueryInstance({
      repoRoot: repoRoot.value,
    });

    await queryInstance.read({ files: [fileA.value], ruleIds: [] });
    await queryInstance.read({ files: [fileB.value], ruleIds: ["cd/no-class"] });

    expect(createEslint).toHaveBeenCalledTimes(1);
  });

  it("reads a path ESLint ignores as ignored, without asking for its configuration", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const calculateConfigForFile = vi.fn<EslintSurface["calculateConfigForFile"]>();

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        calculateConfigForFile,
        isPathIgnored: vi.fn<EslintSurface["isPathIgnored"]>().mockResolvedValue(true),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        { configFile: { kind: "none" }, setting: { outcome: "ok", value: { ignored: "ignored" } } },
      ],
    ]);
    expect(calculateConfigForFile).not.toHaveBeenCalled();
  });

  it("asks for no configuration when it is given no rule", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const calculateConfigForFile = vi.fn<EslintSurface["calculateConfigForFile"]>();

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        calculateConfigForFile,
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: [] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: { outcome: "ok", value: { ignored: "checked", states: [] } },
        },
      ],
    ]);
    expect(calculateConfigForFile).not.toHaveBeenCalled();
  });

  it("asks ESLint for each file's configuration once, and reads each asked rule's state from it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const calculateConfigForFile = vi
      .fn<EslintSurface["calculateConfigForFile"]>()
      .mockResolvedValueOnce({ rules: { "cd/no-class": [2], "pd/no-tmp": [0, "strict"] } })
      .mockResolvedValueOnce({ rules: { "cd/no-class": [0] } });

    const readings = await createPort({
      createEslint: vi
        .fn<CreateEslint>()
        .mockReturnValue({ ...idleSurface, calculateConfigForFile }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value, fileB.value], ruleIds: ["cd/no-class", "pd/no-tmp"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "ok",
            value: {
              ignored: "checked",
              states: [
                {
                  ruleId: "cd/no-class",
                  state: { state: "configured", severity: 2, options: [] },
                },
                {
                  ruleId: "pd/no-tmp",
                  state: { state: "configured", severity: 0, options: ["strict"] },
                },
              ],
            },
          },
        },
      ],
      [
        "src/b.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "ok",
            value: {
              ignored: "checked",
              states: [
                {
                  ruleId: "cd/no-class",
                  state: { state: "configured", severity: 0, options: [] },
                },
                { ruleId: "pd/no-tmp", state: { state: "rule-absent" } },
              ],
            },
          },
        },
      ],
    ]);
    expect(calculateConfigForFile.mock.calls).toEqual([
      [{ filePath: "src/a.ts" }],
      [{ filePath: "src/b.ts" }],
    ]);
  });

  it("reads an undefined resolved configuration as file-ignored", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue(idleSurface),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "ok",
            value: {
              ignored: "checked",
              states: [{ ruleId: "cd/no-class", state: { state: "file-ignored" } }],
            },
          },
        },
      ],
    ]);
  });

  it("reports a resolved configuration the schema refuses as runner-invalid-output, naming the file and the field", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        calculateConfigForFile: vi
          .fn<EslintSurface["calculateConfigForFile"]>()
          .mockResolvedValue({ rules: { "cd/no-class": ["error"] } }),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "failed",
            error: {
              kind: "runner-invalid-output",
              detail: {
                kind: "file-config-refused",
                file: "src/a.ts",
                fields: [
                  {
                    kind: "field-refused",
                    path: ["rules", "cd/no-class", 0],
                    refusal: { kind: "value-not-allowed", allowed: [0, 1, 2] },
                  },
                ],
              },
            },
          },
        },
      ],
    ]);
  });

  it("reports ESLint refusing to redefine a plugin while answering a rule state as plugin-conflict", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        calculateConfigForFile: vi
          .fn<EslintSurface["calculateConfigForFile"]>()
          .mockRejectedValue(
            new Error('Config "team": Key "plugins": Cannot redefine plugin "cd".'),
          ),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "failed",
            error: {
              kind: "plugin-conflict",
              detail: {
                kind: "parser-text",
                parser: "eslint",
                text: 'Config "team": Key "plugins": Cannot redefine plugin "cd".',
              },
            },
          },
        },
      ],
    ]);
  });

  it("reports any other rejection while answering a rule state as team-config-unloadable", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        calculateConfigForFile: vi
          .fn<EslintSurface["calculateConfigForFile"]>()
          .mockRejectedValue(new Error("Unexpected token in eslint.config.js")),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: {
            outcome: "failed",
            error: {
              kind: "team-config-unloadable",
              detail: {
                kind: "parser-text",
                parser: "eslint",
                text: "Unexpected token in eslint.config.js",
              },
            },
          },
        },
      ],
    ]);
  });

  it("names the config ESLint finds for a file, so a failure to load it can say which config it was", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const findConfigFile = vi
      .fn<EslintSurface["findConfigFile"]>()
      .mockResolvedValue("/repo/fixtures/broken/eslint.config.mjs");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, findConfigFile }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: [] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "found", path: "/repo/fixtures/broken/eslint.config.mjs" },
          setting: { outcome: "ok", value: { ignored: "checked", states: [] } },
        },
      ],
    ]);
    expect(findConfigFile.mock.calls).toEqual([[{ filePath: fileA.value }]]);
  });

  it("says no config applies when ESLint finds none for the file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue(idleSurface),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: [] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "none" },
          setting: { outcome: "ok", value: { ignored: "checked", states: [] } },
        },
      ],
    ]);
  });

  it("names the config ESLint finds for a file whose ignored state that config keeps it from telling", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        isPathIgnored: vi
          .fn<EslintSurface["isPathIgnored"]>()
          .mockRejectedValue(new Error("Unexpected token in eslint.config.js")),
        findConfigFile: vi
          .fn<EslintSurface["findConfigFile"]>()
          .mockResolvedValue("/repo/src/eslint.config.js"),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "found", path: "/repo/src/eslint.config.js" },
          setting: {
            outcome: "failed",
            error: {
              kind: "team-config-unloadable",
              detail: {
                kind: "parser-text",
                parser: "eslint",
                text: "Unexpected token in eslint.config.js",
              },
            },
          },
        },
      ],
    ]);
  });

  it("says the config is unknown when ESLint cannot search for one", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        findConfigFile: vi
          .fn<EslintSurface["findConfigFile"]>()
          .mockRejectedValue(new Error("ENOENT")),
      }),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: [] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "unknown" },
          setting: { outcome: "ok", value: { ignored: "checked", states: [] } },
        },
      ],
    ]);
  });

  it("names the config above each folder without asking whether ESLint ignores it, which would load that config", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const folders = { inner: "fixtures/bad", outer: "fixtures" };
    assert(areRepoPaths(folders));
    const findConfigFile = vi
      .fn<EslintSurface["findConfigFile"]>()
      .mockResolvedValueOnce("/repo/fixtures/eslint.config.mjs")
      .mockResolvedValueOnce("/repo/eslint.config.mjs");
    const surface = {
      ...idleSurface,
      isPathIgnored: vi.fn<EslintSurface["isPathIgnored"]>(),
      findConfigFile,
    };

    const configFiles = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue(surface),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .readConfigFiles({ folders: [folders.inner, folders.outer] });

    expect([...configFiles]).toEqual([
      ["fixtures/bad", { kind: "found", path: "/repo/fixtures/eslint.config.mjs" }],
      ["fixtures", { kind: "found", path: "/repo/eslint.config.mjs" }],
    ]);
    expect(findConfigFile.mock.calls).toEqual([
      [{ filePath: "fixtures/bad" }],
      [{ filePath: "fixtures" }],
    ]);
    expect(surface.isPathIgnored).not.toHaveBeenCalled();
  });

  it("reports ESLint failing to build as tool-failed", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const createEslint = vi
      .fn<CreateEslint>()
      .mockThrow(new Error("Invalid Options: unknown option"));

    const readings = await createPort({ createEslint })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "unknown" },
          setting: {
            outcome: "failed",
            error: {
              kind: "tool-failed",
              detail: {
                kind: "parser-text",
                parser: "eslint",
                text: "Invalid Options: unknown option",
              },
            },
          },
        },
      ],
    ]);
  });

  it("gives the text of something thrown that is not an error", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const readings = await createPort({
      createEslint: vi.fn<CreateEslint>().mockThrow("the plugin threw a string"),
    })
      .createQueryInstance({ repoRoot: repoRoot.value })
      .read({ files: [fileA.value], ruleIds: ["cd/no-class"] });

    expect([...readings]).toEqual([
      [
        "src/a.ts",
        {
          configFile: { kind: "unknown" },
          setting: {
            outcome: "failed",
            error: {
              kind: "tool-failed",
              detail: { kind: "parser-text", parser: "eslint", text: "the plugin threw a string" },
            },
          },
        },
      ],
    ]);
  });
});

describe("createGovernanceInstance", () => {
  it("builds ESLint on the runner's own complete configuration, never the team's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const createEslint = vi.fn<CreateEslint>().mockReturnValue(idleSurface);

    await createPort({ createEslint })
      .createGovernanceInstance({
        repoRoot: repoRoot.value,
        plugins: { cd: classAndFunctionPlugin },
        rules: [{ ruleId: "cd/no-class", options: [] }],
      })
      .lintFiles({ files: [fileA.value] });

    expect(createEslint).toHaveBeenCalledWith({
      options: {
        cwd: "/repo",
        overrideConfigFile: true,
        ignore: false,
        allowInlineConfig: false,
        overrideConfig: {
          files: ["**/*.{ts,tsx,mts,cts}"],
          plugins: { cd: classAndFunctionPlugin, "hone-core": HONE_CORE_PLUGIN },
          rules: { "cd/no-class": "error", "hone-core/inline-config": "error" },
        },
      },
    });
  });

  it("lints the requested files and returns ESLint's results", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const lintFiles = vi.fn<EslintSurface["lintFiles"]>().mockResolvedValue([lintedA]);

    const linted = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, lintFiles }),
    })
      .createGovernanceInstance({
        repoRoot: repoRoot.value,
        plugins: { cd: classAndFunctionPlugin },
        rules: [{ ruleId: "cd/no-class", options: [] }],
      })
      .lintFiles({ files: [fileA.value, fileB.value] });

    expect([linted, lintFiles.mock.calls]).toEqual([
      { outcome: "ok", value: [lintedA] },
      [[{ filePaths: ["src/a.ts", "src/b.ts"] }]],
    ]);
  });

  it("gives no results for no files, without calling ESLint, which would read an empty list as the whole folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const lintFiles = vi.fn<EslintSurface["lintFiles"]>().mockResolvedValue([lintedA]);
    const governance = createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, lintFiles }),
    }).createGovernanceInstance({
      repoRoot: repoRoot.value,
      plugins: { cd: classAndFunctionPlugin },
      rules: [{ ruleId: "cd/no-class", options: [] }],
    });

    const linted = await governance.lintFiles({ files: [] });

    expect([linted, lintFiles.mock.calls]).toEqual([{ outcome: "ok", value: [] }, []]);
  });

  it("reports a rejecting lint as tool-failed", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const linted = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        lintFiles: vi
          .fn<EslintSurface["lintFiles"]>()
          .mockRejectedValue(new Error("visitor is not a function")),
      }),
    })
      .createGovernanceInstance({
        repoRoot: repoRoot.value,
        plugins: { cd: classAndFunctionPlugin },
        rules: [{ ruleId: "cd/no-class", options: [] }],
      })
      .lintFiles({ files: [fileA.value] });

    expect(linted).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "eslint", text: "visitor is not a function" },
      },
    });
  });
});

describe("lintSourceCases", () => {
  it("lints each case's source as text under its file name", async () => {
    const casesClass = createRepoPath("cases/class.ts");
    assert(casesClass.outcome === "ok");
    const noClass = createRepoPath("cases/no-class.ts");
    assert(noClass.outcome === "ok");
    const lintText = vi.fn<EslintSurface["lintText"]>().mockResolvedValue([]);

    await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, lintText }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [
        { ...classCase, fileName: casesClass.value },
        { name: "no-class", source: "const a = 1;\n", expectedLines: [], fileName: noClass.value },
      ],
    });

    expect(lintText.mock.calls).toEqual([
      [{ code: "const a = 1;\nclass A {}\n", filePath: "cases/class.ts" }],
      [{ code: "const a = 1;\n", filePath: "cases/no-class.ts" }],
    ]);
  });

  it("builds ESLint on the governance configuration for the one requested rule, ignoring any configuration file", async () => {
    const casesClass = createRepoPath("cases/class.ts");
    assert(casesClass.outcome === "ok");
    const createEslint = vi.fn<CreateEslint>().mockReturnValue(idleSurface);

    await createPort({ createEslint }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [{ ...classCase, fileName: casesClass.value }],
    });

    expect(createEslint).toHaveBeenCalledWith({
      options: {
        cwd: conformanceRoot,
        overrideConfigFile: true,
        ignore: false,
        allowInlineConfig: false,
        overrideConfig: {
          files: ["**/*.{ts,tsx,mts,cts}"],
          plugins: { cd: classAndFunctionPlugin, "hone-core": HONE_CORE_PLUGIN },
          rules: { "cd/no-class": "error", "hone-core/inline-config": "error" },
        },
      },
    });
  });

  it("reports an inline-config-unreadable message as tool-failed", async () => {
    const casesClass = createRepoPath("cases/class.ts");
    assert(casesClass.outcome === "ok");

    const verdicts = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        lintText: vi.fn<EslintSurface["lintText"]>().mockResolvedValue([
          {
            filePath: "/install/mechanisms/eslint/CD-14/cases/class.ts",
            messages: [
              {
                ruleId: "hone-core/inline-config",
                messageId: "inline-config-unreadable",
                line: 1,
                column: 1,
                message: "inline configuration comments could not be read",
              },
            ],
          },
        ]),
      }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [{ ...classCase, fileName: casesClass.value }],
    });

    expect(verdicts).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "case-inline-config-unreadable", caseName: "class" },
      },
    });
  });

  it("reports a case holding a fatal message as runner-invalid-output naming that case", async () => {
    const casesClass = createRepoPath("cases/class.ts");
    assert(casesClass.outcome === "ok");

    const verdicts = await createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        lintText: vi.fn<EslintSurface["lintText"]>().mockResolvedValue([
          {
            filePath: "/install/mechanisms/eslint/CD-14/cases/class.ts",
            messages: [
              {
                ruleId: null,
                line: 1,
                column: 7,
                message: "Parsing error: '{' expected.",
                fatal: true,
              },
            ],
          },
        ]),
      }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [{ ...classCase, fileName: casesClass.value }],
    });

    expect(verdicts).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: {
          kind: "case-unlinted",
          caseName: "class",
          messages: [
            { kind: "parser-text", parser: "eslint", text: "Parsing error: '{' expected." },
          ],
        },
      },
    });
  });
});

describe("ignoredByConfig, whether one named config really ignores a path", () => {
  it("builds ESLint on that config from its own folder, matching the asked path so an unconfigured path is not taken for an ignored one", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const isPathIgnored = vi.fn<EslintSurface["isPathIgnored"]>().mockResolvedValue(true);
    const createEslint = vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, isPathIgnored });

    const ignored = await createPort({ createEslint }).ignoredByConfig({
      configFile: "/repo/eslint.config.mjs",
      cwd: repoRoot.value,
      path: "fixtures/bad/hone-folder-probe",
    });

    expect({ ignored, built: createEslint.mock.calls, asked: isPathIgnored.mock.calls }).toEqual({
      ignored: { outcome: "ok", value: "ignored" },
      built: [
        [
          {
            options: {
              cwd: "/repo",
              overrideConfigFile: "/repo/eslint.config.mjs",
              matchedFiles: ["fixtures/bad/hone-folder-probe"],
            },
          },
        ],
      ],
      asked: [[{ filePath: "fixtures/bad/hone-folder-probe" }]],
    });
  });

  it("answers checked for a path the config does not ignore", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const ignoredByConfig = createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue(idleSurface),
    }).ignoredByConfig({
      configFile: "/repo/eslint.config.mjs",
      cwd: repoRoot.value,
      path: "src/a.ts",
    });

    await expect(ignoredByConfig).resolves.toEqual({ outcome: "ok", value: "checked" });
  });

  it("reports the config failing to load as team-config-unloadable", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const ignoredByConfig = createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        isPathIgnored: vi
          .fn<EslintSurface["isPathIgnored"]>()
          .mockRejectedValue(new Error("Unexpected token ';'")),
      }),
    }).ignoredByConfig({
      configFile: "/repo/eslint.config.mjs",
      cwd: repoRoot.value,
      path: "src/a.ts",
    });

    await expect(ignoredByConfig).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
      },
    });
  });
});

describe("ignoredByPatterns, whether ignore patterns given on a command line ignore each path", () => {
  it("builds one ESLint from the script's folder with no config file and only those patterns, matching each asked path so an unconfigured path is not taken for an ignored one", async () => {
    const isPathIgnored = vi
      .fn<EslintSurface["isPathIgnored"]>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const createEslint = vi.fn<CreateEslint>().mockReturnValue({ ...idleSurface, isPathIgnored });
    const packageFolder = createAbsoluteRoot("/repo/packages/a");
    assert(packageFolder.outcome === "ok");

    const ignored = await createPort({ createEslint }).ignoredByPatterns({
      cwd: packageFolder.value,
      patterns: ["dist/**"],
      paths: ["src/a.ts", "dist/b.ts"],
    });

    expect({ ignored, built: createEslint.mock.calls, asked: isPathIgnored.mock.calls }).toEqual({
      ignored: { outcome: "ok", value: ["checked", "ignored"] },
      built: [
        [
          {
            options: {
              cwd: "/repo/packages/a",
              overrideConfigFile: true,
              ignorePatterns: ["dist/**"],
              matchedFiles: ["src/a.ts", "dist/b.ts"],
            },
          },
        ],
      ],
      asked: [[{ filePath: "src/a.ts" }], [{ filePath: "dist/b.ts" }]],
    });
  });

  it("reports a pattern ESLint cannot use as tool-failed", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const ignoredByPatterns = createPort({
      createEslint: vi.fn<CreateEslint>().mockReturnValue({
        ...idleSurface,
        isPathIgnored: vi
          .fn<EslintSurface["isPathIgnored"]>()
          .mockRejectedValue(new Error("Invalid pattern")),
      }),
    }).ignoredByPatterns({ cwd: repoRoot.value, patterns: ["["], paths: ["src/a.ts"] });

    await expect(ignoredByPatterns).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "eslint", text: "Invalid pattern" },
      },
    });
  });
});
