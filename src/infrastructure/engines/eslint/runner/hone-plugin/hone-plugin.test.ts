import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import cd27Plugin from "../../../protocol/plugin-rules/test-modifiers.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import {
  type HonePluginSources,
  honePluginAt,
  honePluginWithEditionsAt,
  mapBindingsToEditionFor,
  honePluginFailureText,
  mapSelectionToReusedRules,
} from "./hone-plugin.ts";

const SILENT_BOUNDARY: EslintMajorBoundary = {
  nearestLookup: { flags: [] },
  reportDataOf: () => undefined,
  declarationText: "declare const projection: readonly unknown[];\nexport default projection;\n",
};

const SKIPPED_TESTS_CHECK: PluginCheck = {
  name: "skipped-tests",
  symptom: {
    name: "test-switched-off",
    title: "Test switched off",
    ruleSet: "hone",
  },
  engines: [{ name: "eslint" }],
};

const PIECE_FILE =
  "/install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json";

const PLUGIN_MODULE_PATH =
  "/install/src/infrastructure/engines/eslint/test-switched-off/focused-tests/eslint-plugin.ts";

const PIECE_TEXT =
  '{"version":2,"anchor":{"kind":"file"},"implementation":{"symptom":"test-switched-off","check":"focused-tests"},"settings":{"rule":"skipped-tests"}}';

const SHARED_PIECE_TEXT =
  '{"version":2,"anchor":{"kind":"keyword","keyword":"only"},"settings":{"pluginNamespace":"hone-cd27","pluginModule":"eslint-plugin.ts","rule":"focused-tests"}}';

const PIECE_READ: ReturnType<FileTextPort["read"]> = { outcome: "ok", value: PIECE_TEXT };

const PLUGIN_LOADED: ModuleLoad = { outcome: "ok", value: { default: cd27Plugin } };

const INSTALL_ROOT = "/install";

const createPlugin = (request: {
  readonly read: ReturnType<FileTextPort["read"]>;
  readonly load: ModuleLoad;
  readonly installRoot: AbsolutePath;
}) => {
  const read = vi
    .fn<FileTextPort["read"]>()
    .mockReturnValueOnce(request.read)
    .mockReturnValueOnce({ outcome: "ok", value: SHARED_PIECE_TEXT });
  const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue(request.load);
  const built = honePluginAt({
    checks: [SKIPPED_TESTS_CHECK],
    installRoot: request.installRoot,
    fileText: {
      read,
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    },
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    modules: { load },
    boundary: SILENT_BOUNDARY,
    reusedRulesFor: () => ({ read: vi.fn<ReusedRulePort["read"]>() }),
    editionFor: () => FIRST_EDITION,
  });
  return { built, read, load };
};

describe("honePluginAt", () => {
  it("builds the plugin from the piece of each ESLint check and the plugin module that piece names", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: PIECE_READ,
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        rules: { "test-switched-off#skipped-tests": expect.anything() },
      },
    });
  });

  it("reads the check's piece under the install root", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { built, read } = createPlugin({
      read: PIECE_READ,
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    });

    await built;

    expect(read).toHaveBeenCalledWith({ path: PIECE_FILE });
  });

  it("loads the plugin module from beside the piece", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const { built, load } = createPlugin({
      read: PIECE_READ,
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    });

    await built;

    expect(load).toHaveBeenCalledWith({ path: PLUGIN_MODULE_PATH });
  });

  it("fails naming a piece that cannot be read", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: {
        outcome: "failed",
        error: { kind: "unreadable", path: PIECE_FILE, detail: "ENOENT" },
      },
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-unreadable",
        pieceFile: PIECE_FILE,
        detail: "test-switched-off#skipped-tests: ENOENT",
      },
    });
  });

  it("fails naming a piece that is not JSON", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: { outcome: "ok", value: "not json" },
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-source-invalid",
        pieceFile: PIECE_FILE,
        detail: expect.stringContaining("not json"),
      },
    });
  });

  it("fails naming a piece whose check settings declaration Hone refuses", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: {
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"implementation":{"symptom":"test-switched-off","check":"focused-tests"},"settings":{"rule":"skipped-tests"},"checkSettings":{"names":{"default":["a"],"kind":"text-list","choices":[["a"]]}}}',
      },
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-settings-refused",
        pieceFile: PIECE_FILE,
        refusal: { kind: "choices-on-a-list", setting: "names", settingKind: "text-list" },
      },
    });
  });

  it("fails naming a piece that names no plugin module", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: { outcome: "ok", value: '{"version":2,"anchor":{"kind":"file"},"settings":{}}' },
      load: PLUGIN_LOADED,
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: { kind: "piece-source-invalid", pieceFile: PIECE_FILE, detail: expect.any(String) },
    });
  });

  it("fails naming a plugin module that cannot be loaded", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: PIECE_READ,
      load: {
        outcome: "failed",
        error: { kind: "module-unloadable", path: PLUGIN_MODULE_PATH, detail: "SyntaxError" },
      },
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-unloadable",
        pieceFile: PIECE_FILE,
        path: PLUGIN_MODULE_PATH,
        detail: "SyntaxError",
      },
    });
  });

  it("fails naming a plugin module that exports nothing", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: PIECE_READ,
      load: { outcome: "ok", value: "not a module" },
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-invalid",
        pieceFile: PIECE_FILE,
        pluginModule: "eslint-plugin.ts",
        detail: expect.any(String),
      },
    });
  });

  it("fails naming a plugin module whose default export is not an ESLint plugin", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const built = await createPlugin({
      read: PIECE_READ,
      load: { outcome: "ok", value: { default: { rules: "none" } } },
      installRoot: installRoot.value,
    }).built;

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-invalid",
        pieceFile: PIECE_FILE,
        pluginModule: "eslint-plugin.ts",
        detail: expect.any(String),
      },
    });
  });
});

describe("honePluginAt for a piece that reuses an outside rule", () => {
  it("takes the rule the piece reuses from the loaded toolchain", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: () => ({}) };
    const reusedRead = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: reusedRule });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value:
        '{"version":2,"anchor":{"kind":"keyword","keyword":"function"},"settings":{"pluginNamespace":"hone-cd40","reuses":"typescript-eslint","rule":"max-params"}}',
    });
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const parameterCount: PluginCheck = {
      name: "parameter-count",
      symptom: { name: "positional-parameters", title: "Positional parameters", ruleSet: "hone" },
      engines: [{ name: "eslint" }],
    };
    const reusedRulesFor = vi
      .fn<HonePluginSources["reusedRulesFor"]>()
      .mockReturnValue({ read: reusedRead });

    const built = await honePluginAt({
      checks: [parameterCount],
      installRoot: installRoot.value,
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: { load },
      boundary: SILENT_BOUNDARY,
      reusedRulesFor,
      editionFor: () => FIRST_EDITION,
    });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        rules: {
          "positional-parameters#parameter-count": {
            meta: { type: "suggestion" },
            create: expect.any(Function),
          },
        },
      },
    });
    expect({ ports: reusedRulesFor.mock.calls, reads: reusedRead.mock.calls }).toEqual({
      ports: [[parameterCount]],
      reads: [[{ reuses: "typescript-eslint", rule: "max-params" }]],
    });
    expect(load).not.toHaveBeenCalled();
  });

  it.each([
    { edition: "2", reuses: "typescript-eslint" },
    { edition: "3", reuses: "typescript-eslint-extended" },
  ] as const)(
    "takes the rule from the source the check's edition $edition reaches",
    async ({ edition, reuses }) => {
      const installRoot = createAbsoluteRoot("/install");
      assert(installRoot.outcome === "ok");
      const bound = createEdition(edition);
      assert(bound.outcome === "ok");
      const reusedRead = vi.fn<ReusedRulePort["read"]>().mockReturnValue({
        outcome: "ok",
        value: { meta: { type: "suggestion" }, create: () => ({}) },
      });
      const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"keyword","keyword":"identifier"},"settings":{"pluginNamespace":"hone-cd6","reuses":"typescript-eslint","reusesByEdition":{"3":"typescript-eslint-extended"},"rule":"naming-convention"}}',
      });
      const namingConvention: PluginCheck = {
        name: "naming-convention",
        symptom: { name: "name-off-its-casing", title: "Name off its casing", ruleSet: "hone" },
        engines: [{ name: "eslint" }],
      };

      await honePluginAt({
        checks: [namingConvention],
        installRoot: installRoot.value,
        fileText: {
          read,
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
          write: vi.fn<FileTextPort["write"]>(),
        },
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        boundary: SILENT_BOUNDARY,
        reusedRulesFor: () => ({ read: reusedRead }),
        editionFor: () => bound.value,
      });

      expect(reusedRead.mock.calls).toEqual([[{ reuses, rule: "naming-convention" }]]);
    },
  );
});

const NAMING_PIECE_TEXT =
  '{"version":2,"anchor":{"kind":"keyword","keyword":"identifier"},"settings":{"pluginNamespace":"hone-cd6","reuses":"typescript-eslint","reusesByEdition":{"3":"typescript-eslint-extended"},"rule":"naming-convention"}}';

const NAMING_CONVENTION_CHECK: PluginCheck = {
  name: "naming-convention",
  symptom: { name: "name-off-its-casing", title: "Name off its casing", ruleSet: "hone" },
  engines: [{ name: "eslint" }],
};

const PLAIN_NAMING_RULE: PieceRule = {
  meta: { type: "suggestion", messages: { named: "plain" } },
  create: () => ({}),
};

const EXTENDED_NAMING_RULE: PieceRule = {
  meta: { type: "suggestion", messages: { named: "extended" } },
  create: () => ({}),
};

const PLAIN_NAMING_WORDING = {
  meta: { type: "suggestion", messages: { named: "Name off its casing: plain" } },
  create: expect.any(Function),
};

const EXTENDED_NAMING_WORDING = {
  meta: { type: "suggestion", messages: { named: "Name off its casing: extended" } },
  create: expect.any(Function),
};

describe("honePluginWithEditionsAt", () => {
  it("builds each check at the first edition, and again in symptom words at each edition its piece changes source", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const reusedRead = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: PLAIN_NAMING_RULE })
      .mockReturnValueOnce({ outcome: "ok", value: PLAIN_NAMING_RULE })
      .mockReturnValueOnce({ outcome: "ok", value: EXTENDED_NAMING_RULE });
    const namingPiece = { outcome: "ok", value: NAMING_PIECE_TEXT } as const;
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce(namingPiece)
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"keyword","keyword":"identifier"},"settings":{"pluginNamespace":"hone-cd8","reuses":"typescript-eslint","rule":"max-params"}}',
      })
      .mockReturnValueOnce(namingPiece);
    const parameterCount: PluginCheck = {
      name: "parameter-count",
      symptom: { name: "positional-parameters", title: "Positional parameters", ruleSet: "hone" },
      engines: [{ name: "eslint" }],
    };

    const built = await honePluginWithEditionsAt({
      checks: [NAMING_CONVENTION_CHECK, parameterCount],
      installRoot: installRoot.value,
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      boundary: SILENT_BOUNDARY,
      reusedRulesFor: () => ({ read: reusedRead }),
    });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        rules: {
          "name-off-its-casing#naming-convention": PLAIN_NAMING_WORDING,
          "positional-parameters#parameter-count": {
            meta: { type: "suggestion", messages: { named: "Positional parameters: plain" } },
            create: expect.any(Function),
          },
        },
        editions: {
          "3": {
            rules: { "name-off-its-casing#naming-convention": EXTENDED_NAMING_WORDING },
          },
        },
      },
    });
    expect(reusedRead.mock.calls).toEqual([
      [{ reuses: "typescript-eslint", rule: "naming-convention" }],
      [{ reuses: "typescript-eslint", rule: "max-params" }],
      [{ reuses: "typescript-eslint-extended", rule: "naming-convention" }],
    ]);
  });
});

describe("honePluginAt and honePluginWithEditionsAt at edition 3", () => {
  it("give a check bound at edition 3 the same rule wording, embedded and published", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const third = createEdition("3");
    assert(third.outcome === "ok");
    const reusedRead = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: EXTENDED_NAMING_RULE })
      .mockReturnValueOnce({ outcome: "ok", value: PLAIN_NAMING_RULE })
      .mockReturnValueOnce({ outcome: "ok", value: EXTENDED_NAMING_RULE });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: NAMING_PIECE_TEXT });
    const fileText = {
      read,
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });
    const modules = { load: vi.fn<ModuleLoaderPort["load"]>() };

    const embedded = await honePluginAt({
      checks: [NAMING_CONVENTION_CHECK],
      installRoot: installRoot.value,
      fileText,
      path,
      modules,
      boundary: SILENT_BOUNDARY,
      reusedRulesFor: () => ({ read: reusedRead }),
      editionFor: () => third.value,
    });
    const published = await honePluginWithEditionsAt({
      checks: [NAMING_CONVENTION_CHECK],
      installRoot: installRoot.value,
      fileText,
      path,
      modules,
      boundary: SILENT_BOUNDARY,
      reusedRulesFor: () => ({ read: reusedRead }),
    });

    expect({ embedded, published }).toEqual({
      embedded: {
        outcome: "ok",
        value: {
          meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
          rules: { "name-off-its-casing#naming-convention": EXTENDED_NAMING_WORDING },
        },
      },
      published: {
        outcome: "ok",
        value: {
          meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
          rules: { "name-off-its-casing#naming-convention": PLAIN_NAMING_WORDING },
          editions: {
            "3": { rules: { "name-off-its-casing#naming-convention": EXTENDED_NAMING_WORDING } },
          },
        },
      },
    });
  });
});

describe("mapBindingsToEditionFor", () => {
  it("gives each built-in ESLint check the edition its binding runs, and the first edition otherwise", () => {
    const third = createEdition("3");
    assert(third.outcome === "ok");
    const fourth = createEdition("4");
    assert(fourth.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const editionFor = mapBindingsToEditionFor({
      bindings: [
        {
          address: "name-off-its-casing#naming-convention",
          ruleSet: "hone",
          engine: "eslint",
          edition: third.value,
        },
        {
          address: "positional-parameters#parameter-count",
          ruleSet: "hone",
          engine: "oxlint",
          edition: fourth.value,
        },
        {
          address: "test-switched-off#skipped-tests",
          ruleSet: { name: acme.value },
          engine: "eslint",
          edition: fourth.value,
        },
      ],
    });
    const check = (request: { readonly symptom: string; readonly name: string }): PluginCheck => ({
      name: request.name,
      symptom: { name: request.symptom, title: request.symptom, ruleSet: "hone" },
      engines: [{ name: "eslint" }],
    });

    const editions = [
      editionFor(check({ symptom: "name-off-its-casing", name: "naming-convention" })),
      editionFor(check({ symptom: "positional-parameters", name: "parameter-count" })),
      editionFor(check({ symptom: "test-switched-off", name: "skipped-tests" })),
    ];

    expect(editions).toEqual(["3", "1", "1"]);
  });
});

describe("mapSelectionToReusedRules", () => {
  it("reads a selected check's reused rule through the port it is handed, so an unread source fails", () => {
    const reusedRules: ReusedRulePort = {
      read: (request) => ({ outcome: "failed", error: { kind: "source-unread", ...request } }),
    };
    const reusedRulesFor = mapSelectionToReusedRules({
      selectedRuleIds: new Set(["hone/test-switched-off#skipped-tests"]),
      reusedRules,
    });

    const port = reusedRulesFor(SKIPPED_TESTS_CHECK);

    expect(port).toBe(reusedRules);
  });

  it("gives an unselected check the rule that reports nothing when its reused source was not read", () => {
    const reusedRulesFor = mapSelectionToReusedRules({
      selectedRuleIds: new Set(["hone/authored-class-or-this#class-keyword"]),
      reusedRules: {
        read: (request) => ({ outcome: "failed", error: { kind: "source-unread", ...request } }),
      },
    });

    const read = reusedRulesFor(SKIPPED_TESTS_CHECK).read({
      reuses: "typescript-eslint",
      rule: "max-params",
    });

    expect(read).toEqual({ outcome: "ok", value: RULE_WITHOUT_SOURCE });
  });
});

describe("honePluginFailureText", () => {
  it.each([
    {
      failure: { kind: "piece-unreadable", pieceFile: PIECE_FILE, detail: "ENOENT" },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json cannot be read: ENOENT",
    },
    {
      failure: {
        kind: "piece-source-invalid",
        pieceFile: PIECE_FILE,
        detail: "clauses: expected array",
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json is not an ESLint piece: clauses: expected array",
    },
    {
      failure: {
        kind: "plugin-unloadable",
        pieceFile: PIECE_FILE,
        path: PLUGIN_MODULE_PATH,
        detail: "SyntaxError",
      },
      text: "the plugin module /install/src/infrastructure/engines/eslint/test-switched-off/focused-tests/eslint-plugin.ts cannot be loaded: SyntaxError",
    },
    {
      failure: {
        kind: "plugin-invalid",
        pieceFile: PIECE_FILE,
        pluginModule: "eslint-plugin.ts",
        detail: "rules: expected record",
      },
      text: "the plugin module eslint-plugin.ts of the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json is not an ESLint plugin: rules: expected record",
    },
    {
      failure: {
        kind: "piece-settings-refused",
        pieceFile: PIECE_FILE,
        refusal: { kind: "choices-on-a-list", setting: "names", settingKind: "text-list" },
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json declares its check setting names in a form Hone refuses: choices-on-a-list",
    },
    {
      failure: {
        kind: "piece-settings-refused",
        pieceFile: PIECE_FILE,
        refusal: {
          kind: "default-refused",
          refusal: { kind: "not-a-text-list", setting: "markers" },
        },
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json declares its check setting markers in a form Hone refuses: default-refused",
    },
    {
      failure: { kind: "piece-rule-missing", pieceFile: PIECE_FILE, rule: "skipped-tests" },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json runs the rule skipped-tests, which its plugin module does not hold",
    },
    {
      failure: {
        kind: "rule-missing",
        pieceFile: PIECE_FILE,
        reuses: "typescript-eslint",
        rule: "no-such-rule",
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json cannot be built: the reused rule no-such-rule is not one typescript-eslint holds",
    },
    {
      failure: {
        kind: "source-unread",
        pieceFile: PIECE_FILE,
        reuses: "typescript-eslint",
        rule: "max-params",
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json cannot be built: the reused rule max-params needs typescript-eslint, which this run did not read",
    },
    {
      failure: {
        kind: "rule-needs-types",
        pieceFile: PIECE_FILE,
        reuses: "typescript-eslint",
        rule: "await-thenable",
      },
      text: "the piece /install/src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json cannot be built: the reused rule await-thenable needs type information, which the eslint engine does not give a rule; if Oxlint has the rule, run the check on the oxlint engine",
    },
    {
      failure: { kind: "check-rule-missing", ruleId: "hone/test-switched-off#skipped-tests" },
      text: "the check hone/test-switched-off#skipped-tests runs on ESLint, but no piece of this install holds its rule",
    },
  ] as const)("says $failure.kind as $text", ({ failure, text }) => {
    const failureText = honePluginFailureText({ failure });

    expect(failureText).toBe(text);
  });
});
