import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { type EslintToolchain } from "../eslint-port/eslint-surface.ts";
import { createEslintPort, createGovernanceConfig } from "../eslint-port/surface-port.ts";
import { eslintPluginModuleSchema } from "../pieces/eslint-plugin-schema.ts";
import { eslint9ToolchainModules } from "./eslint-9/eslint-9-engine.ts";
import { type Rule } from "./eslint-instance.ts";
import { defaultEslintToolchainPeers, loadEslintToolchain } from "./eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "./reused-rule-sources.ts";

const PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../../..`,
  installForm: "source",
});

const ESLINT_LINES = [
  { line: "eslint-10", eslintMajor: /^10\./, modules: PEERS.modules },
  { line: "eslint-9", eslintMajor: /^9\./, modules: eslint9ToolchainModules },
];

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

const inlineConfigCwd = absolutePathSchema.parse(import.meta.dirname);

const conformanceRoot = absolutePathSchema.parse(
  `${import.meta.dirname}/../../authored-class-or-this/class-keyword`,
);

const LINTED_FILE = createDefaultPathPort({}).join({ segments: [inlineConfigCwd, "src/a.ts"] });

const lintGovernanceText = (request: {
  readonly code: string;
  readonly toolchain: EslintToolchain;
}) =>
  request.toolchain
    .createEslint({
      options: {
        cwd: inlineConfigCwd,
        overrideConfigFile: true,
        ignore: false,
        allowInlineConfig: false,
        overrideConfig: createGovernanceConfig({
          plugins: { cd: classAndFunctionPlugin },
          rules: [{ ruleId: "cd/no-class", options: [] }],
        }),
      },
    })
    .lintText({ code: request.code, filePath: "src/a.ts" });

describe.each(ESLINT_LINES)("lintSourceCases over real $line", ({ modules, eslintMajor }) => {
  it("loads the ESLint major its name states", async () => {
    const peers = { location: PEERS.location, modules };

    const toolchain = await loadEslintToolchain({ peers });

    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");
    expect(toolchain.value.eslintVersion).toMatch(eslintMajor);
  });

  it("returns each case's flagged lines for the requested rule", async () => {
    const casesClass = createRepoPath("cases/class.ts");
    assert(casesClass.outcome === "ok");
    const noClass = createRepoPath("cases/no-class.ts");
    assert(noClass.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const verdicts = await createEslintPort({
      toolchain: toolchain.value,
      reusedRuleSources: createReusedRuleSourcesPort({ location: PEERS.location, modules }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [
        {
          name: "class",
          source: "const a = 1;\nclass A {}\n",
          expectedLines: [2],
          fileName: casesClass.value,
        },
        {
          name: "no-class",
          source: "const a = 1;\n",
          expectedLines: [],
          fileName: noClass.value,
        },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [
        { caseName: "class", flaggedLines: [2] },
        { caseName: "no-class", flaggedLines: [] },
      ],
    });
  });

  it("does not flag lines for another rule of the same plugin", async () => {
    const functionAndClass = createRepoPath("cases/function-and-class.ts");
    assert(functionAndClass.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const verdicts = await createEslintPort({
      toolchain: toolchain.value,
      reusedRuleSources: createReusedRuleSourcesPort({ location: PEERS.location, modules }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [
        {
          name: "function-and-class",
          source: "function f() {}\nclass A {}\n",
          expectedLines: [2],
          fileName: functionAndClass.value,
        },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [{ caseName: "function-and-class", flaggedLines: [2] }],
    });
  });

  it("ignores the inline-config message and is not silenced by a disable comment", async () => {
    const disabledClass = createRepoPath("cases/disabled-class.ts");
    assert(disabledClass.outcome === "ok");
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const verdicts = await createEslintPort({
      toolchain: toolchain.value,
      reusedRuleSources: createReusedRuleSourcesPort({ location: PEERS.location, modules }),
    }).lintSourceCases({
      cwd: conformanceRoot,
      plugin: classAndFunctionPlugin,
      pluginNamespace: "cd",
      rule: "no-class",
      options: [],
      cases: [
        {
          name: "disabled-class",
          source: "/* eslint-disable */\nclass A {}\n",
          expectedLines: [2],
          fileName: disabledClass.value,
        },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [{ caseName: "disabled-class", flaggedLines: [2] }],
    });
  });
});

describe.each(ESLINT_LINES)("the hone-core/inline-config rule over real $line", ({ modules }) => {
  it.each([
    {
      form: "a disable naming no rule",
      code: "/* eslint-disable */\nconst a = 1;\n",
      message: "/* eslint-disable */",
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 21,
    },
    {
      form: "a disable naming the selected rule",
      code: "const a = 1;\n/* eslint-disable cd/no-class */\n",
      message: "/* eslint-disable cd/no-class */",
      line: 2,
      column: 1,
      endLine: 2,
      endColumn: 33,
    },
    {
      form: "a disable-line naming the selected rule",
      code: "const a = 1; // eslint-disable-line cd/no-class\n",
      message: "// eslint-disable-line cd/no-class",
      line: 1,
      column: 14,
      endLine: 1,
      endColumn: 48,
    },
    {
      form: "a disable-next-line naming the selected rule",
      code: "// eslint-disable-next-line cd/no-class\nconst a = 1;\n",
      message: "// eslint-disable-next-line cd/no-class",
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 40,
    },
    {
      form: "a disable naming the selected rule among others, with a justification",
      code: "/* eslint-disable no-console, cd/no-class -- generated */\n",
      message: "/* eslint-disable no-console, cd/no-class -- generated */",
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 58,
    },
  ])(
    "reports $form as inline-disable on its line",
    async ({ code, message, line, column, endLine, endColumn }) => {
      const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
      assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

      const linted = await lintGovernanceText({ code, toolchain: toolchain.value });

      expect(linted).toEqual([
        {
          filePath: LINTED_FILE,
          messages: [
            {
              ruleId: "hone-core/inline-config",
              messageId: "inline-disable",
              message,
              line,
              column,
              endLine,
              endColumn,
            },
          ],
        },
      ]);
    },
  );

  it("reports a rule-config comment turning the selected rule off as inline-rule-config on its line", async () => {
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const linted = await lintGovernanceText({
      code: 'const a = 1;\n/* eslint cd/no-class: "off" */\n',
      toolchain: toolchain.value,
    });

    expect(linted).toEqual([
      {
        filePath: LINTED_FILE,
        messages: [
          {
            ruleId: "hone-core/inline-config",
            messageId: "inline-rule-config",
            message: '/* eslint cd/no-class: "off" */',
            line: 2,
            column: 1,
            endLine: 2,
            endColumn: 32,
          },
        ],
      },
    ]);
  });

  it.each([
    {
      form: "a block disable",
      code: "const a = 1;\n  /* eslint-disable cd/no-class */  \n",
      text: "/* eslint-disable cd/no-class */",
      messageId: "inline-disable",
      line: 2,
      column: 3,
      endLine: 2,
      endColumn: 35,
    },
    {
      form: "a line disable",
      code: "const a = 1; // eslint-disable-line cd/no-class\n",
      text: "// eslint-disable-line cd/no-class",
      messageId: "inline-disable",
      line: 1,
      column: 14,
      endLine: 1,
      endColumn: 48,
    },
    {
      form: "a rule-config comment",
      code: '/* eslint cd/no-class: "off" */\n',
      text: '/* eslint cd/no-class: "off" */',
      messageId: "inline-rule-config",
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 32,
    },
  ])(
    "carries $form exactly as written in source, trimmed, as its message",
    async ({ code, text, messageId, line, column, endLine, endColumn }) => {
      const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
      assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

      const linted = await lintGovernanceText({ code, toolchain: toolchain.value });

      expect(linted).toEqual([
        {
          filePath: LINTED_FILE,
          messages: [
            {
              ruleId: "hone-core/inline-config",
              messageId,
              message: text,
              line,
              column,
              endLine,
              endColumn,
            },
          ],
        },
      ]);
    },
  );

  it("reports an eslint comment whose configuration does not parse as inline-rule-config", async () => {
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const linted = await lintGovernanceText({
      code: "/* eslint cd/no-class: [ */\n",
      toolchain: toolchain.value,
    });

    expect(linted).toEqual([
      {
        filePath: LINTED_FILE,
        messages: [
          {
            ruleId: "hone-core/inline-config",
            messageId: "inline-rule-config",
            message: "/* eslint cd/no-class: [ */",
            line: 1,
            column: 1,
            endLine: 1,
            endColumn: 28,
          },
        ],
      },
    ]);
  });

  it.each([
    { form: "an enable comment", text: "/* eslint-enable */", endColumn: 20 },
    {
      form: "an enable comment naming the selected rule",
      text: "/* eslint-enable cd/no-class */",
      endColumn: 32,
    },
  ])(
    "reports $form as inline-enable, so a disable it closes is read as line-scoped",
    async ({ text, endColumn }) => {
      const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
      assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

      const linted = await lintGovernanceText({ code: `${text}\n`, toolchain: toolchain.value });

      expect(linted).toEqual([
        {
          filePath: LINTED_FILE,
          messages: [
            {
              ruleId: "hone-core/inline-config",
              messageId: "inline-enable",
              message: text,
              line: 1,
              column: 1,
              endLine: 1,
              endColumn,
            },
          ],
        },
      ]);
    },
  );

  it.each([
    { form: "a disable naming only another rule", code: "/* eslint-disable no-console */\n" },
    { form: "a rule-config comment for another rule", code: '/* eslint no-console: "off" */\n' },
    {
      form: "an enable comment naming only another rule",
      code: "/* eslint-enable no-console */\n",
    },
    { form: "a global comment", code: "/* global foo */\n" },
    { form: "an exported comment", code: "/* exported foo */\n" },
    { form: "a comment that is not a directive", code: "/* not a directive */\n" },
  ])("reports nothing for $form", async ({ code }) => {
    const toolchain = await loadEslintToolchain({ peers: { location: PEERS.location, modules } });
    assert(toolchain.outcome === "ok", "the toolchain loads from the development install");

    const linted = await lintGovernanceText({ code, toolchain: toolchain.value });

    expect(linted).toEqual([{ filePath: LINTED_FILE, messages: [] }]);
  });
});
