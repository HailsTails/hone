import { describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { runOxlint } from "./oxlint-port.ts";

const cli = `${import.meta.dirname}/../../../../../../node_modules/oxlint/bin/oxlint`;

describe("runOxlint", () => {
  it("maps native diagnostics to the source and preserves columns when disables are present", async () => {
    const sources = [
      { fileName: "src/value.ts", source: "const label = 'oxlint-disable';\n" },
      {
        fileName: "src/value.ts",
        source:
          "// eslint-disable-next-line @typescript-eslint/no-explicit-any\nconst café: any = 1;\n/* oxlint-disable */ const value: any = 2;",
      },
      { fileName: "src/value.mts", source: "export const value: unknown = 1;" },
    ];

    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources,
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        { rule: "typescript/no-explicit-any", index: 1, line: 2, column: 13, spanText: "any" },
        { rule: "typescript/no-explicit-any", index: 1, line: 3, column: 35, spanText: "any" },
      ],
    });
  });

  it("counts a void this parameter and distinguishes rebinding from a property assignment", async () => {
    const sources = [
      {
        fileName: "src/change.ts",
        source: "function change(this: void, a: number, b: number) {\n  a++;\n  return a + b;\n}\n",
      },
      {
        fileName: "src/set.ts",
        source: "function set(item: { value: number }) { item.value = 1; }",
      },
    ];

    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        { kind: "native", id: "eslint/max-params", options: [{ max: 2, countVoidThis: true }] },
        { kind: "native", id: "eslint/no-param-reassign", options: [{ props: false }] },
      ],
      sources,
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        {
          rule: "eslint/max-params",
          index: 0,
          line: 1,
          column: 16,
          spanText: "(this: void, a: number, b: number)",
        },
        { rule: "eslint/no-param-reassign", index: 0, line: 2, column: 3, spanText: "a" },
      ],
    });
  });

  it("preserves distinct source basenames for filename-sensitive plugins", async () => {
    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        {
          kind: "plugin",
          namespace: "hone-filename",
          id: "hone-filename/filename-case",
          module: `${import.meta.dirname}/../../../protocol/plugin-rules/filename-case.ts`,
          options: [],
        },
      ],
      sources: [
        { fileName: "one/Bad_Name.ts", source: "const answer = 42;" },
        { fileName: "two/good-name.ts", source: "const answer = 42;" },
      ],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [{ rule: "hone-filename/filename-case", index: 0, line: 1, column: 1, spanText: "" }],
    });
  });

  it("registers a shared plugin once when two selected checks use it", async () => {
    const module = `${import.meta.dirname}/../../../protocol/plugin-rules/test-modifiers.ts`;
    const namespace = "hone-test-modifiers";

    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        { kind: "plugin", namespace, module, id: "hone-test-modifiers/focused-tests", options: [] },
        {
          kind: "plugin",
          namespace,
          module,
          id: "hone-test-modifiers/skipped-tests",
          options: ["conditional-and-todo"],
        },
      ],
      sources: [
        {
          fileName: "src/cache.test.ts",
          source: "test.only('run', () => {});\ntest.todo('later');",
        },
      ],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        {
          rule: "hone-test-modifiers/focused-tests",
          index: 0,
          line: 1,
          column: 6,
          spanText: "only",
        },
        {
          rule: "hone-test-modifiers/skipped-tests",
          index: 0,
          line: 2,
          column: 6,
          spanText: "todo",
        },
      ],
    });
  });

  it("gives a rule that needs types the types of the source it lints", async () => {
    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [{ kind: "typed", id: "typescript/no-unsafe-assignment", options: [] }],
      sources: [
        { fileName: "src/value.ts", source: 'const value = JSON.parse("1");' },
        { fileName: "src/safe.ts", source: 'const value: unknown = JSON.parse("1");' },
      ],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        {
          rule: "typescript/no-unsafe-assignment",
          index: 0,
          line: 1,
          column: 7,
          spanText: 'value = JSON.parse("1")',
        },
      ],
    });
  });

  it("lints a source with the entries of a list typed as maybe missing", async () => {
    const source =
      'export const first = (names: readonly string[]) => { const name = names[0]; return name ?? "Guest"; };';

    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [{ kind: "typed", id: "typescript/no-unnecessary-condition", options: [] }],
      sources: [{ fileName: "src/first.ts", source }],
    });

    expect(sites).toEqual({ outcome: "ok", value: [] });
  });

  it("refuses parser diagnostics", async () => {
    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "src/value.ts", source: "const =;" }],
    });

    expect(sites).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-message-unplaced",
          file: "src/value.ts",
          message: { kind: "parser-text", parser: "oxlint", text: expect.stringMatching(/\S/u) },
        },
      },
    });
  });

  it("fails as the tool when its workspace folder cannot be made under resolveFrom", async () => {
    const resolveFrom = absolutePathSchema.parse(`${import.meta.dirname}/absent-folder`);

    const sites = await runOxlint({
      cli,
      resolveFrom,
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [{ fileName: "src/value.ts", source: "const value = 1;" }],
    });

    expect(sites).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "temporary-directory-failed",
          failure: {
            kind: "parser-text",
            parser: "node",
            text: expect.stringContaining("absent-folder"),
          },
        },
      },
    });
  });

  it("stops at a source it cannot write into its workspace, before Oxlint runs", async () => {
    const sites = await runOxlint({
      cli,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [{ kind: "native", id: "typescript/no-explicit-any", options: [] }],
      sources: [
        { fileName: "src/..", source: "const first: any = 1;" },
        { fileName: "src/value.ts", source: "const second: any = 2;" },
      ],
    });

    expect(sites).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-workspace-file-unwritten",
          path: expect.stringMatching(/[/\\]sources$/u),
          detail: expect.stringMatching(/\bEISDIR\b/u),
        },
      },
    });
  });
});
