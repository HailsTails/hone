import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../../../../domain/rule-set/identifier-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";
import { runConformOnCheck, runConformOnChecks } from "./eslint-conform.ts";

const PIECE_ROOT = "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword";

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const CLASS_ANCHOR = { kind: "keyword", keyword: "class" } as const;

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
  settingValues: {},
  edition: request.edition,
  settings: request.settings,
});

const PLUGIN = {
  rules: { "no-class-authoring": { meta: { type: "problem" as const }, create: () => ({}) } },
};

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

describe("runConformOnCheck", () => {
  it("loads the named piece’s plugin and passes its rule, edition options and cases to the linter", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const acmeClassSettings = {
      pluginNamespace: "acme",
      pluginModule: "class-authoring.ts",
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

    const verdicts = runConformOnCheck({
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
    expect(load).toHaveBeenCalledExactlyOnceWith({
      path: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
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

    await runConformOnCheck({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: firstEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "class-authoring.ts",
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

    const verdicts = await runConformOnCheck({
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

    await runConformOnCheck({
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

  it.each([
    { edition: "2", reuses: "typescript-eslint" },
    { edition: "3", reuses: "typescript-eslint-extended" },
  ] as const)("reads the source the binding's edition $edition reaches, $reuses", async (row) => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const edition = createEdition(row.edition);
    assert(edition.outcome === "ok");
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const read = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: reusedRule });
    const readSources = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValue({ outcome: "ok", value: { read } });

    await runConformOnCheck({
      binding: createAcmePieceBinding({
        address: "name-off-its-casing#naming-convention",
        ruleSetName: acmeRuleSet.value,
        edition: edition.value,
        settings: {
          pluginNamespace: "acme",
          reuses: "typescript-eslint",
          reusesByEdition: { "3": "typescript-eslint-extended" },
          rule: "naming-convention",
        },
      }),
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      eslint: {
        lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>().mockResolvedValue(CLASS_VERDICTS),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: readSources,
        },
      },
    });

    expect({ sources: readSources.mock.calls, rules: read.mock.calls }).toEqual({
      sources: [[{ sources: [row.reuses] }]],
      rules: [[{ reuses: row.reuses, rule: "naming-convention" }]],
    });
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

    const verdicts = await runConformOnCheck({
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
        path: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
        detail: "Cannot find module",
      },
    });
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();

    const verdicts = await runConformOnCheck({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "class-authoring.ts",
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
          pieceRoot: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
          detail: {
            kind: "plugin-unloadable",
            path: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
            detail: "Cannot find module",
          },
        },
      ],
    });
    expect(load).toHaveBeenCalledExactlyOnceWith({
      path: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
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

    const verdicts = await runConformOnCheck({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-keyword",
        ruleSetName: acmeRuleSet.value,
        edition: secondEdition.value,
        settings: {
          pluginNamespace: "acme",
          pluginModule: "class-authoring.ts",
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
          pieceRoot: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
          detail: {
            kind: "piece-rule-missing",
            rule: "no-class-declaration",
          },
        },
      ],
    });
    expect(lintSourceCases).not.toHaveBeenCalled();
  });

  it.each([
    {
      given: "its check runs on Oxlint",
      refused: { engine: "oxlint" },
      pieceRoot: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      detail: {
        kind: "check-on-another-engine",
        address: "authored-class-or-this#static-members-only",
        engine: "oxlint",
        runner: "eslint",
      },
    },
    {
      given: "its settings name no rule",
      refused: { settings: { pluginNamespace: "acme", reuses: "typescript-eslint" } },
      pieceRoot: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      detail: {
        kind: "settings-refused",
        fields: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
      },
    },
    {
      given: "its root is relative",
      refused: { pieceRoot: "infrastructure/engines/eslint/authored-class-or-this/class-keyword" },
      pieceRoot: "infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      detail: { kind: "root-not-absolute" },
    },
    {
      given: "its reused naming rule filters by type",
      refused: {
        settings: {
          pluginNamespace: "acme",
          reuses: "typescript-eslint",
          rule: "naming-convention",
          options: [{ selector: "variable", types: ["boolean"], format: ["PascalCase"] }],
        },
      },
      pieceRoot: "/install/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      detail: {
        kind: "rule-needs-types",
        reuses: "typescript-eslint",
        rule: "naming-convention",
      },
    },
  ] as const)(
    "lints no case and is piece-invalid when $given",
    async ({ refused, pieceRoot, detail }) => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
      const classFile = createRepoPath("cases/class.ts");
      assert(classFile.outcome === "ok");
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();
      const binding = {
        ...createAcmePieceBinding({
          address: "authored-class-or-this#static-members-only",
          ruleSetName: acmeRuleSet.value,
          edition: secondEdition.value,
          settings: REUSED_EXTRANEOUS_CLASS,
        }),
        ...refused,
      };

      const verdicts = await runConformOnCheck({
        binding,
        cases: [{ ...CLASS_CASE, fileName: classFile.value }],
        path: POSIX_PATH,
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        eslint: {
          lintSourceCases,
          reusedRuleSources: {
            readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
            read: vi.fn<ReusedRuleSourcesPort["read"]>(),
          },
        },
      });

      expect(verdicts).toEqual({
        outcome: "failed",
        error: [{ kind: "piece-invalid", pieceRoot, detail }],
      });
      expect(lintSourceCases).not.toHaveBeenCalled();
    },
  );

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

    const verdicts = await runConformOnCheck({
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

  it("lints no case and refuses, naming the case, when a case brings files alongside", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    const otherFile = createRepoPath("cases/other.ts");
    assert(classFile.outcome === "ok");
    assert(otherFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const lintSourceCases = vi.fn<EslintPort["lintSourceCases"]>();
    const load = vi.fn<ModuleLoaderPort["load"]>();

    const verdicts = await runConformOnCheck({
      binding: createAcmePieceBinding({
        address: "authored-class-or-this#class-declaration",
        ruleSetName: acmeRuleSet.value,
        edition: firstEdition.value,
        settings: { pluginModule: "plugin.mjs", rule: "no-class-authoring" },
      }),
      cases: [
        {
          ...CLASS_CASE,
          fileName: classFile.value,
          alongside: [{ fileName: otherFile.value, source: "class B {}\n" }],
        },
      ],
      path: POSIX_PATH,
      modules: { load },
      eslint: {
        lintSourceCases,
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: vi.fn<ReusedRuleSourcesPort["read"]>(),
        },
      },
    });

    expect(verdicts).toEqual({
      outcome: "failed",
      error: [{ kind: "case-alongside-unsupported", caseName: "class" }],
    });
    expect(load).not.toHaveBeenCalled();
    expect(lintSourceCases).not.toHaveBeenCalled();
  });
});

describe("runConformOnChecks", () => {
  it("lints the cases for each check it is given and names each verdict's check", async () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const classFile = createRepoPath("cases/class.ts");
    assert(classFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const classKeyword = createAcmePieceBinding({
      address: "authored-class-or-this#class-keyword",
      ruleSetName: acmeRuleSet.value,
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "acme",
        pluginModule: "class-authoring.ts",
        rule: "no-class-authoring",
      },
    });
    const lintSourceCases = vi
      .fn<EslintPort["lintSourceCases"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: [{ caseName: "class", flaggedLines: [1] }] })
      .mockResolvedValueOnce({ outcome: "ok", value: [{ caseName: "class", flaggedLines: [] }] });

    const verdicts = await runConformOnChecks({
      bindings: [
        classKeyword,
        { ...classKeyword, address: "authored-class-or-this#static-members-only" },
      ],
      cases: [{ ...CLASS_CASE, fileName: classFile.value }],
      path: POSIX_PATH,
      modules: {
        load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
          outcome: "ok",
          value: { default: PLUGIN },
        }),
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
      outcome: "ok",
      value: [
        { check: "authored-class-or-this#class-keyword", caseName: "class", flaggedLines: [1] },
        {
          check: "authored-class-or-this#static-members-only",
          caseName: "class",
          flaggedLines: [],
        },
      ],
    });
    expect(lintSourceCases).toHaveBeenCalledTimes(2);
  });
});
