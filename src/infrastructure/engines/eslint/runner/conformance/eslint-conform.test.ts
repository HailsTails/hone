import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../../../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../../../../domain/rule-set/rule-set-name-of.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";
import {
  type ConfiguredClause,
  conformedCases,
  conformedNamedCases,
  configuredClause,
  type LoadConfiguredPlugin,
  type LoadedClause,
  type Outcome,
  parsedPluginOf,
  pluginOf,
} from "./eslint-conform.ts";

const PIECE_ROOT = "/install/mechanisms/eslint/CD-14";

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const CLASS_CLAUSE = {
  address: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-14"),
    clause: clauseIdOf("class-syntax"),
  },
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: PIECE_ROOT,
  clauseSettings: {},
  settings: {
    pluginNamespace: "hone",
    pluginModule: "cd14/cd14.eslint-plugin.ts",
    rule: "no-class-authoring",
  },
} satisfies Omit<RunnerClause, "edition">;

const PLUGIN = {
  rules: { "no-class-authoring": { meta: { type: "problem" as const }, create: () => ({}) } },
};

const CLASS_MODULE_PATH = "/install/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

const CONFIGURED = {
  settings: {
    pluginNamespace: "hone",
    pluginModule: "cd14/cd14.eslint-plugin.ts",
    rule: "no-class-authoring",
  },
  ruleId: "hone/no-class-authoring",
  source: { kind: "module", modulePath: CLASS_MODULE_PATH },
} satisfies Omit<ConfiguredClause, "clause">;

const CLASS_CASE = {
  name: "class",
  source: "class A {}\n",
  expectedLines: [1],
} satisfies Omit<SourceCase, "fileName">;

const REUSED_EXTRANEOUS_CLASS = {
  pluginNamespace: "acme",
  reuses: "typescript-eslint",
  rule: "no-extraneous-class",
} as const;

const CLASS_VERDICTS: Result<readonly CaseVerdict[], RunnerFailure> = {
  outcome: "ok",
  value: [{ caseName: "class", flaggedLines: [1] }],
};

const eslintLinting = (
  lintSourceCases: EslintPort["lintSourceCases"],
): Pick<EslintPort, "lintSourceCases"> => ({ lintSourceCases });

describe("configuredClause", () => {
  it("reads a clause's piece settings into its rule id and the plugin module's path inside the piece root", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const clause = configuredClause({ clause: classClause, path: POSIX_PATH });

    expect(clause).toEqual({
      outcome: "ok",
      value: configured,
    });
  });

  it("is piece-invalid, naming the piece root, for settings outside the schema", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const clause = configuredClause({
      clause: { ...classClause, settings: { rule: 1 } },
      path: POSIX_PATH,
    });

    expect(clause).toMatchObject({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT },
    });
  });

  it("is piece-invalid for the namespace reserved for the tool's own rules", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const reserved = {
      pluginNamespace: "hone-core",
      pluginModule: "cd14/cd14.eslint-plugin.ts",
      rule: "no-class-authoring",
    };
    const clause = configuredClause({
      clause: { ...classClause, settings: reserved },
      path: POSIX_PATH,
    });

    expect(clause).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: "the plugin namespace hone-core is reserved for hone's own rules",
      },
    });
  });

  it("is piece-invalid for a namespace the clause's rule set does not own", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const acmeClause: RunnerClause = {
      ...classClause,
      address: {
        ruleSet: { name: ruleSetNameOf("acme") },
        discipline: disciplineIdOf("ACME-2"),
        clause: clauseIdOf("scratch-files"),
      },
    };
    const foreign = {
      pluginNamespace: "other",
      pluginModule: "scratch/scratch.eslint-plugin.ts",
      rule: "no-scratch",
    };
    const clause = configuredClause({
      clause: { ...acmeClause, settings: foreign },
      path: POSIX_PATH,
    });

    expect(clause).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail:
          "the plugin namespace other is not owned by the rule set acme; use acme or acme-<name>",
      },
    });
  });

  it("refuses a namespace another rule set owns before the reserved namespace", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const acmeClause: RunnerClause = {
      ...classClause,
      address: {
        ruleSet: { name: ruleSetNameOf("acme") },
        discipline: disciplineIdOf("ACME-2"),
        clause: clauseIdOf("scratch-files"),
      },
    };
    const reserved = {
      pluginNamespace: "hone-core",
      pluginModule: "scratch/scratch.eslint-plugin.ts",
      rule: "no-scratch",
    };
    const clause = configuredClause({
      clause: { ...acmeClause, settings: reserved },
      path: POSIX_PATH,
    });

    expect(clause).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail:
          "the plugin namespace hone-core belongs to Hone; the rule set acme must use acme or acme-<name>",
      },
    });
  });
});

describe("parsedPluginOf", () => {
  it("gives the plugin a loaded module exports as its default", () => {
    const parsedPlugin = parsedPluginOf({ loaded: { outcome: "ok", value: { default: PLUGIN } } });

    expect(parsedPlugin).toEqual({
      outcome: "ok",
      value: {
        rules: {
          "no-class-authoring": { meta: { type: "problem" }, create: expect.any(Function) },
        },
      },
    });
  });

  it("gives the loader's detail when the module did not load", () => {
    const parsedPlugin = parsedPluginOf({
      loaded: {
        outcome: "failed",
        error: { kind: "module-unloadable", path: "/p.ts", detail: "Cannot find module" },
      },
    });

    expect(parsedPlugin).toEqual({ outcome: "failed", error: { detail: "Cannot find module" } });
  });

  it("fails for a module that exports no plugin", () => {
    const parsedPlugin = parsedPluginOf({ loaded: { outcome: "ok", value: {} } });

    expect(parsedPlugin).toMatchObject({
      outcome: "failed",
    });
  });
});

describe("pluginOf", () => {
  it("joins the configured clause with its plugin when the plugin has the clause's rule", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const loaded: Outcome<LoadedClause<ConfiguredClause>> = {
      outcome: "ok",
      value: { ...configured, plugin: PLUGIN },
    };
    const plugin = pluginOf({ parsed: { outcome: "ok", value: PLUGIN }, configured: configured });

    expect(plugin).toEqual(loaded);
  });

  it("is piece-invalid when the plugin has no rule of the clause's name", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const plugin = pluginOf({
      parsed: { outcome: "ok", value: { rules: {} } },
      configured: configured,
    });

    expect(plugin).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: "the plugin has no rule named no-class-authoring",
      },
    });
  });

  it("is piece-invalid with the load's detail when the plugin did not parse", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const plugin = pluginOf({
      parsed: { outcome: "failed", error: { detail: "Cannot find module" } },
      configured: configured,
    });

    expect(plugin).toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: "Cannot find module" },
    });
  });
});

describe("conformedCases", () => {
  it("uses the edition two options when linting a legacy clause's examples", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);
    const settings = {
      pluginNamespace: "hone",
      pluginModule: "cd14/cd14.eslint-plugin.ts",
      rule: "no-class-authoring",
      options: ["first"],
      optionsByEdition: { "2": ["second"] },
    };
    const second = secondEdition.value;
    const clause = { ...CLASS_CLAUSE, edition: second, settings };
    const loadedPlugin = vi.fn<LoadConfiguredPlugin>().mockResolvedValue({
      outcome: "ok",
      value: {
        ...configured,
        clause,
        settings: {
          ...configured.settings,
          options: ["first"],
          optionsByEdition: new Map([[second, ["second"]]]),
        },
        plugin: PLUGIN,
      },
    });

    const verdicts = conformedCases({
      clause,
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      eslint: eslintLinting(lintSourceCases),
      loadedPlugin,
    });

    await expect(verdicts).resolves.toEqual(CLASS_VERDICTS);
    expect(lintSourceCases.mock.calls).toEqual([
      [
        {
          cwd: PIECE_ROOT,
          plugin: PLUGIN,
          pluginNamespace: "hone",
          rule: "no-class-authoring",
          options: ["second"],
          cases: [{ ...CLASS_CASE, fileName: classFile.value }],
        },
      ],
    ]);
  });

  it("lints the cases in the piece root with the plugin the caller loaded, and returns their verdicts", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const loaded: Outcome<LoadedClause<ConfiguredClause>> = {
      outcome: "ok",
      value: { ...configured, plugin: PLUGIN },
    };
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);
    const loadedPlugin = vi.fn<LoadConfiguredPlugin>().mockResolvedValue(loaded);

    const verdicts = conformedCases({
      clause: classClause,
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      eslint: eslintLinting(lintSourceCases),
      loadedPlugin,
    });

    await expect(verdicts).resolves.toEqual(CLASS_VERDICTS);
    expect({ loads: loadedPlugin.mock.calls, lints: lintSourceCases.mock.calls }).toEqual({
      loads: [[{ configured: configured }]],
      lints: [
        [
          {
            cwd: PIECE_ROOT,
            plugin: PLUGIN,
            pluginNamespace: "hone",
            rule: "no-class-authoring",
            options: [],
            cases: [{ ...CLASS_CASE, fileName: classFile.value }],
          },
        ],
      ],
    });
  });

  it("gives the caller's plugin failure without linting", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const failure: Outcome<LoadedClause<ConfiguredClause>> = {
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: "Cannot find module" },
    };
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = conformedCases({
      clause: classClause,
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      eslint: eslintLinting(lintSourceCases),
      loadedPlugin: vi.fn<LoadConfiguredPlugin>().mockResolvedValue(failure),
    });

    await expect(verdicts).resolves.toEqual(failure);
    expect(lintSourceCases).not.toHaveBeenCalled();
  });

  it("is piece-invalid, loading nothing, for settings outside the schema", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const loadedPlugin = vi.fn<LoadConfiguredPlugin>();

    const verdicts = conformedCases({
      clause: { ...classClause, settings: {} },
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      eslint: eslintLinting(vi.fn<EslintPort["lintSourceCases"]>()),
      loadedPlugin,
    });

    await expect(verdicts).resolves.toMatchObject({
      outcome: "failed",
      error: { kind: "piece-invalid" },
    });
    expect(loadedPlugin).not.toHaveBeenCalled();
  });

  it("is piece-invalid when the piece root is not an absolute path", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = { ...CLASS_CLAUSE, edition: firstEdition.value };
    const configured: ConfiguredClause = { ...CONFIGURED, clause: classClause };
    const loaded: Outcome<LoadedClause<ConfiguredClause>> = {
      outcome: "ok",
      value: { ...configured, plugin: PLUGIN },
    };

    const verdicts = conformedCases({
      clause: { ...classClause, pieceRoot: "relative/CD-14" },
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      eslint: eslintLinting(vi.fn<EslintPort["lintSourceCases"]>()),
      loadedPlugin: vi.fn<LoadConfiguredPlugin>().mockResolvedValue(loaded),
    });

    await expect(verdicts).resolves.toMatchObject({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: "relative/CD-14" },
    });
  });
});

describe("conformedNamedCases", () => {
  it("loads the named piece’s plugin and passes its rule, edition options and cases to the linter", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { default: PLUGIN },
    });
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = conformedNamedCases({
      binding: {
        address: "authored-class-or-this#class-keyword",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        anchor: CLASS_CLAUSE.anchor,
        pieceRoot: PIECE_ROOT,
        checkSettings: {},
        edition: secondEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "cd14/cd14.eslint-plugin.ts",
          rule: "no-class-authoring",
          options: [{ allowed: true }],
          optionsByEdition: { "2": [{ allowed: false }] },
        },
      },
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: { load },
      eslint: {
        lintSourceCases,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),

          read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
            outcome: "ok",
            value: { read: vi.fn<ReusedRulePort["read"]>() },
          }),
        },
      },
    });

    await expect(verdicts).resolves.toEqual(CLASS_VERDICTS);
    expect(load).toHaveBeenCalledExactlyOnceWith({ path: CLASS_MODULE_PATH });
    expect(lintSourceCases).toHaveBeenCalledExactlyOnceWith({
      cwd: PIECE_ROOT,
      plugin: {
        rules: {
          "no-class-authoring": { create: expect.any(Function), meta: { type: "problem" } },
        },
      },
      pluginNamespace: "acme",
      rule: "no-class-authoring",
      options: [{ allowed: false }],
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
    });
  });

  it("passes the rule a piece reuses from the loaded toolchain to the linter, loading no module", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const read = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: reusedRule });
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "ok", value: { read } });
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = await conformedNamedCases({
      binding: {
        address: "authored-class-or-this#static-members-only",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        anchor: CLASS_CLAUSE.anchor,
        pieceRoot: PIECE_ROOT,
        checkSettings: {},
        edition: secondEdition.value,
        settings: REUSED_EXTRANEOUS_CLASS,
      },
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: { load },
      eslint: {
        lintSourceCases,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    expect(verdicts).toEqual(CLASS_VERDICTS);
    expect(readSources.mock.calls).toEqual([[{ sources: ["typescript-eslint"] }]]);
    expect(load).not.toHaveBeenCalled();
    expect(lintSourceCases.mock.calls).toEqual([
      [
        {
          cwd: PIECE_ROOT,
          plugin: { rules: { "no-extraneous-class": reusedRule } },
          pluginNamespace: "acme",
          rule: "no-extraneous-class",
          options: [],
          cases: [{ ...CLASS_CASE, fileName: classFile.value }],
        },
      ],
    ]);
  });

  it("lints no case and fails when the package a piece reuses is unavailable", async () => {
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const readSources = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = await conformedNamedCases({
      binding: {
        address: "authored-class-or-this#static-members-only",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        anchor: CLASS_CLAUSE.anchor,
        pieceRoot: PIECE_ROOT,
        checkSettings: {},
        edition: secondEdition.value,
        settings: REUSED_EXTRANEOUS_CLASS,
      },
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      eslint: {
        lintSourceCases,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    expect(verdicts).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });
    expect(lintSourceCases).not.toHaveBeenCalled();
  });
});
