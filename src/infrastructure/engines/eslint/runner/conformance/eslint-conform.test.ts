import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { createClauseId } from "../../../../../domain/rule-set/create-clause-id.ts";
import { createDisciplineId } from "../../../../../domain/rule-set/create-discipline-id.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../../../../domain/rule-set/identifier-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";
import {
  type ConfiguredClause,
  conformedNamedCases,
  configuredClause,
  parsedPluginOf,
} from "./eslint-conform.ts";

const PIECE_ROOT = "/install/mechanisms/eslint/CD-14";

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const CLASS_ANCHOR = { kind: "keyword", keyword: "class" } as const;

const createClassClause = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    address: request.classSyntax,
    anchor: CLASS_ANCHOR,
    pieceRoot: PIECE_ROOT,
    clauseSettings: {},
    settings: {
      pluginNamespace: "hone",
      pluginModule: "cd14/cd14.eslint-plugin.ts",
      rule: "no-class-authoring",
    },
  }) satisfies Omit<RunnerClause, "edition">;

const createAcmePieceBinding = (request: {
  readonly address: CheckAddressText;
  readonly ruleSetName: RuleSetName;
  readonly edition: Edition;
  readonly settings: unknown;
}): LintCheckBinding => ({
  address: request.address,
  ruleSet: { name: request.ruleSetName },
  engine: "eslint",
  checkOptions: { kind: "piece" },
  anchor: CLASS_ANCHOR,
  pieceRoot: PIECE_ROOT,
  checkSettings: {},
  edition: request.edition,
  settings: request.settings,
});

const PLUGIN = {
  rules: { "no-class-authoring": { meta: { type: "problem" as const }, create: () => ({}) } },
};

const CLASS_MODULE_PATH = "/install/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts";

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

describe("configuredClause", () => {
  it("reads a clause's piece settings into its rule id and the plugin module's path inside the piece root", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: firstEdition.value,
    };
    const configured: ConfiguredClause = {
      settings: {
        pluginNamespace: "hone",
        pluginModule: "cd14/cd14.eslint-plugin.ts",
        rule: "no-class-authoring",
      },
      ruleId: "hone/no-class-authoring",
      source: { kind: "module", modulePath: CLASS_MODULE_PATH },
      clause: classClause,
    };

    const clause = configuredClause({ clause: classClause, path: POSIX_PATH });

    expect(clause).toEqual({
      outcome: "ok",
      value: configured,
    });
  });

  it("is piece-invalid, naming the piece root, for settings outside the schema", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: firstEdition.value,
    };

    const clause = configuredClause({
      clause: { ...classClause, settings: { rule: 1 } },
      path: POSIX_PATH,
    });

    expect(clause).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail:
          "✖ Invalid input: expected string, received undefined\n  → at pluginNamespace\n✖ Invalid input: expected string, received number\n  → at rule\n✖ Invalid input: expected string, received undefined\n  → at pluginModule",
      },
    });
  });

  it("is piece-invalid for the namespace reserved for the tool's own rules", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: firstEdition.value,
    };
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
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const acme2 = createDisciplineId("ACME-2");
    assert(acme2.outcome === "ok");
    const scratchFiles = createClauseId("scratch-files");
    assert(scratchFiles.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: firstEdition.value,
    };
    const acmeClause: RunnerClause = {
      ...classClause,
      address: {
        ruleSet: { name: acmeRuleSet.value },
        discipline: acme2.value,
        clause: scratchFiles.value,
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
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const acme2 = createDisciplineId("ACME-2");
    assert(acme2.outcome === "ok");
    const scratchFiles = createClauseId("scratch-files");
    assert(scratchFiles.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classClause: RunnerClause = {
      ...createClassClause({ classSyntax: classSyntax.value }),
      edition: firstEdition.value,
    };
    const acmeClause: RunnerClause = {
      ...classClause,
      address: {
        ruleSet: { name: acmeRuleSet.value },
        discipline: acme2.value,
        clause: scratchFiles.value,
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

    expect(parsedPlugin).toEqual({
      outcome: "failed",
      error: { detail: "✖ Invalid input: expected object, received undefined\n  → at default" },
    });
  });
});

describe("conformedNamedCases", () => {
  it("loads the named piece’s plugin and passes its rule, edition options and cases to the linter", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const acmeClassSettings = {
      pluginNamespace: "acme",
      pluginModule: "cd14/cd14.eslint-plugin.ts",
      rule: "no-class-authoring",
      options: [{ allowed: true }],
      optionsByEdition: { "2": [{ allowed: false }] },
    };
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { default: PLUGIN },
    });
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    const verdicts = conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: acmeClassSettings,
      }),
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

  it("asks for no reused package for a piece that loads its own plugin module", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readSources = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "ok",
      value: { read: vi.fn<ReusedRulePort["read"]>() },
    });

    await conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: firstEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "cd14/cd14.eslint-plugin.ts",
          rule: "no-class-authoring",
        },
      }),
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: {
        load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
          outcome: "ok",
          value: { default: PLUGIN },
        }),
      },
      eslint: {
        lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>().mockResolvedValue(CLASS_VERDICTS),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    expect(readSources.mock.calls).toEqual([[{ sources: [] }]]);
  });

  it("passes the rule a piece reuses from the loaded toolchain to the linter, loading no module", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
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
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#static-members-only",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: REUSED_EXTRANEOUS_CLASS,
      }),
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

  it("asks for ESLint's own rules and passes the reached edition's options for a piece reusing a core rule", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const readSources = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "ok",
      value: { read: () => ({ outcome: "ok", value: reusedRule }) },
    });
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue(CLASS_VERDICTS);

    await conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#static-members-only",
        ruleSetName: acmeRuleSet.value,
        edition: thirdEdition.value,
        settings: {
          pluginNamespace: "acme",
          reuses: "eslint",
          rule: "no-restricted-syntax",
          options: ["ThrowStatement"],
          optionsByEdition: { "2": ["ThrowStatement", "TryStatement"] },
        },
      }),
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

    expect(readSources.mock.calls).toEqual([[{ sources: ["eslint"] }]]);
    expect(lintSourceCases.mock.calls).toEqual([
      [
        {
          cwd: PIECE_ROOT,
          plugin: { rules: { "no-restricted-syntax": reusedRule } },
          pluginNamespace: "acme",
          rule: "no-restricted-syntax",
          options: ["ThrowStatement", "TryStatement"],
          cases: [{ ...CLASS_CASE, fileName: classFile.value }],
        },
      ],
    ]);
  });

  it("lints only the cases its check's scope reaches and flags nothing in the others", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const testFile = createRepoPath("src/load.test.ts");
    assert(testFile.outcome === "ok");
    const productionFile = createRepoPath("src/load.ts");
    assert(productionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValue({ outcome: "ok", value: [{ caseName: "in a test", flaggedLines: [1] }] });

    const verdicts = await conformedNamedCases({
      binding: {
        ...createAcmePieceBinding({
          address: "authored-class-or-this#static-members-only",
          ruleSetName: acmeRuleSet.value,
          edition: firstEdition.value,
          settings: REUSED_EXTRANEOUS_CLASS,
        }),
        scope: "tests",
      },
      cases: [
        { ...CLASS_CASE, name: "in a test", fileName: testFile.value },
        { ...CLASS_CASE, name: "in production", fileName: productionFile.value },
      ],
      path: POSIX_PATH,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      eslint: {
        lintSourceCases,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
            outcome: "ok",
            value: { read: () => ({ outcome: "ok", value: reusedRule }) },
          }),
        },
      },
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [
        { caseName: "in a test", flaggedLines: [1] },
        { caseName: "in production", flaggedLines: [] },
      ],
    });
    expect(lintSourceCases.mock.calls).toEqual([
      [
        {
          cwd: PIECE_ROOT,
          plugin: { rules: { "no-extraneous-class": reusedRule } },
          pluginNamespace: "acme",
          rule: "no-extraneous-class",
          options: [],
          cases: [{ ...CLASS_CASE, name: "in a test", fileName: testFile.value }],
        },
      ],
    ]);
  });

  it("lints no case and is piece-invalid, naming the module, when the piece's plugin cannot load", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: CLASS_MODULE_PATH,
        detail: "Cannot find module",
      },
    });
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = await conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "cd14/cd14.eslint-plugin.ts",
          rule: "no-class-authoring",
        },
      }),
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

    expect(verdicts).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/install/mechanisms/eslint/CD-14",
          detail:
            "the plugin module /install/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.ts cannot be loaded: Cannot find module",
        },
      ],
    });
    expect(load).toHaveBeenCalledExactlyOnceWith({ path: CLASS_MODULE_PATH });
    expect(lintSourceCases).not.toHaveBeenCalled();
  });

  it("lints no case and is piece-invalid when the piece's plugin holds no rule of the name its settings give", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = await conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "cd14/cd14.eslint-plugin.ts",
          rule: "no-class-declaration",
        },
      }),
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: {
        load: vi
          .fn<ModuleLoaderPort["load"]>()
          .mockResolvedValue({ outcome: "ok", value: { default: PLUGIN } }),
      },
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

    expect(verdicts).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/install/mechanisms/eslint/CD-14",
          detail: "the plugin has no rule named no-class-declaration",
        },
      ],
    });
    expect(lintSourceCases).not.toHaveBeenCalled();
  });

  it("lints no case and fails when the package a piece reuses is unavailable", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const readSources = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.73.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = await conformedNamedCases({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#static-members-only",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: REUSED_EXTRANEOUS_CLASS,
      }),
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
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.73.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
    expect(lintSourceCases).not.toHaveBeenCalled();
  });
});
