import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { eslint9ToolchainModules } from "./eslint-9/eslint-9-engine.ts";
import { createEslintOptions, lintedFileOf } from "./eslint-instance.ts";

const PARSER = await eslint9ToolchainModules.typescriptParser();

const OPTIONS_CWD = "/repo";

const NO_LOOKUP = { flags: [] };

const NAMED_LOOKUP = { flags: ["a-lookup-flag"] };

describe("createEslintOptions, which asks ESLint for the configuration nearest each file", () => {
  it("passes the options through unchanged when the boundary names no lookup flag", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NO_LOOKUP,
      parser: PARSER,
      options: { cwd: optionsCwd.value },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
    });
  });

  it("asks ESLint for the lookup by the flags the boundary names", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NAMED_LOOKUP,
      parser: PARSER,
      options: { cwd: optionsCwd.value },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
      flags: ["a-lookup-flag"],
    });
  });

  it("names no lookup flag when a configuration file is named", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NAMED_LOOKUP,
      parser: PARSER,
      options: {
        cwd: optionsCwd.value,
        overrideConfigFile: true,
        ignore: false,
        allowInlineConfig: false,
      },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
      overrideConfigFile: true,
      ignore: false,
      allowInlineConfig: false,
    });
  });
});

describe("createEslintOptions for a question about one path", () => {
  it("matches the named paths with a files-only override block", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NO_LOOKUP,
      parser: PARSER,
      options: {
        cwd: optionsCwd.value,
        overrideConfigFile: "/repo/eslint.config.mjs",
        matchedFiles: ["src/a.ts"],
      },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
      overrideConfigFile: "/repo/eslint.config.mjs",
      overrideConfig: { files: ["src/a.ts"] },
    });
  });
});
describe("createEslintOptions for ignore patterns", () => {
  it("passes the patterns to ESLint as its own ignorePatterns option", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NO_LOOKUP,
      parser: PARSER,
      options: {
        cwd: optionsCwd.value,
        overrideConfigFile: true,
        ignorePatterns: ["dist/**"],
        matchedFiles: ["src/a.ts"],
      },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
      overrideConfigFile: true,
      ignorePatterns: ["dist/**"],
      overrideConfig: { files: ["src/a.ts"] },
    });
  });
});

describe("createEslintOptions for the governance block", () => {
  it("gives the block the TypeScript parser of the toolchain, keeping its files, plugins and rules", () => {
    const optionsCwd = createAbsoluteRoot(OPTIONS_CWD);
    assert(optionsCwd.outcome === "ok");

    const eslintOptions = createEslintOptions({
      nearestLookup: NO_LOOKUP,
      parser: PARSER,
      options: {
        cwd: optionsCwd.value,
        overrideConfigFile: true,
        overrideConfig: {
          files: ["**/*.ts"],
          plugins: {},
          rules: { "cd/no-class": "error", "cd/max": ["error", { max: 2 }] },
        },
      },
    });

    expect(eslintOptions).toEqual({
      cwd: optionsCwd.value,
      overrideConfigFile: true,
      overrideConfig: {
        files: ["**/*.ts"],
        languageOptions: { parser: PARSER },
        plugins: {},
        rules: { "cd/no-class": "error", "cd/max": ["error", { max: 2 }] },
      },
    });
  });
});

describe("lintedFileOf", () => {
  it("keeps where each message's reported span ends, and leaves it out of a message reported at a point", () => {
    const lintResult: Parameters<typeof lintedFileOf>[0] = {
      filePath: "/repo/src/a.ts",
      messages: [
        {
          ruleId: "naming/convention",
          messageId: "doesNotMatchFormat",
          severity: 2,
          line: 3,
          column: 7,
          endLine: 3,
          endColumn: 14,
          message: "Variable name `GIT_DIR` must match one of the following formats",
        },
        { ruleId: null, severity: 2, line: 1, column: 1, message: "Parsing error", fatal: true },
      ],
      suppressedMessages: [],
      errorCount: 2,
      fatalErrorCount: 1,
      warningCount: 0,
      fixableErrorCount: 0,
      fixableWarningCount: 0,
      usedDeprecatedRules: [],
    };

    const linted = lintedFileOf(lintResult);

    expect(linted).toStrictEqual({
      filePath: "/repo/src/a.ts",
      messages: [
        {
          ruleId: "naming/convention",
          messageId: "doesNotMatchFormat",
          line: 3,
          column: 7,
          endLine: 3,
          endColumn: 14,
          message: "Variable name `GIT_DIR` must match one of the following formats",
        },
        { ruleId: null, line: 1, column: 1, message: "Parsing error", fatal: true },
      ],
    });
  });
});
