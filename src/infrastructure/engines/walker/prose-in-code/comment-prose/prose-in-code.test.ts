import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./prose-in-code.ts";

const SOURCE_FILE = repoPathSchema.parse("src/build-order.ts");
const BINDING: CheckBinding = {
  address: "prose-in-code#comment-prose",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/prose-in-code/comment-prose",
  settingValues: {
    trackerPatterns: {
      kind: "pattern-list",
      value: [/^\((?:#[1-9]\d*|[A-Za-z][\w-]*-[1-9]\d*|[Hh][Tt][Tt][Pp][Ss]?:\/\/\S+)\)$/],
    },
  },
  edition: FIRST_EDITION,
  settings: { module: "prose-in-code.ts" },
};

const parsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("prose in code", () => {
  it("fails preparation when the binding holds no pattern-list trackerPatterns", () => {
    assert(parsePort.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, settingValues: { trackerPatterns: { kind: "text-list", value: ["("] } } },
      ],
      repository: {
        files: [SOURCE_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsePort.value.syntaxApi,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/install/walker/prose-in-code/comment-prose",
        check: "prose-in-code#comment-prose",
        settingKind: "pattern-list",
        setting: "trackerPatterns",
      },
    });
  });

  it.each([
    {
      name: "reports line comments, block comments, and JSDoc at the opening delimiter",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        "// Explains the name.\n/* Explains the value. */\n/** Explains the type. */\nexport const order = 1;",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "// Explains the name.",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "/* Explains the value. */",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "/** Explains the type. */",
        },
      ],
    },
    {
      name: "allows tracked TODOs and recognised tool directives",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        "/// <reference types=\"node\" />\n// TODO(spec-42)\n// @ts-expect-error (spec-42)\nexport const answer: number = 'wrong';",
      expected: [],
    },
    {
      name: "recognises environment, optimiser, bundler and licence directives",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        '// \u0040vitest-environment jsdom\nconst value = /* @__PURE__ */ build();\nconst load = () => import(/* webpackChunkName: "order" */ "./order.ts");\n/*! license GPL-3.0 */\n/* eslint-env node */',
      expected: [],
    },
    {
      name: "requires a tracker reference and allows URLs without an issue number",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source: "// TODO(v2)\n// TODO(2025)\n// TODO(https://example.test/issues)\n// TODO (#16)",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "// TODO(v2)",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "// TODO(2025)",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 4, column: 0 },
          snippet: "// TODO (#16)",
        },
      ],
    },
    {
      name: "passes pure annotations, preservation notices and Vitest environment options",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        "// \u0040vitest-environment-options {}\n/*! @preserve license */\nexport const order = /*#__PURE__*/ createOrder();",
      expected: [],
    },
    {
      name: "reports extra parenthesised TODO text and prose that resembles a licence notice",
      bindings: [
        {
          ...BINDING,
          settingValues: { trackerPatterns: { kind: "pattern-list", value: [/.*/] } },
        } satisfies CheckBinding,
      ],
      file: SOURCE_FILE,
      source:
        "// TODO(https://example.test/1)(becauseTheSourceChanged)\n/* TODO(https://example.test/issues) */\n/* TODO(legacy) */\n/*! license: the fallback handles this */\n/*! license the fallback handles this */\n/* @__PURE__ explains why */",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "// TODO(https://example.test/1)(becauseTheSourceChanged)",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "/* TODO(legacy) */",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 4, column: 0 },
          snippet: "/*! license: the fallback handles this */",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 5, column: 0 },
          snippet: "/*! license the fallback handles this */",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 6, column: 0 },
          snippet: "/* @__PURE__ explains why */",
        },
      ],
    },
    {
      name: "uses the configured tracker and reports any words following a valid pointer",
      bindings: [
        {
          ...BINDING,
          settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/] } },
        } satisfies CheckBinding,
      ],
      file: SOURCE_FILE,
      source: "// TODO(OPS-18)\n// TODO(OTHER-18)\n// TODO(OPS-18) because retry may fail",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "// TODO(OTHER-18)",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "// TODO(OPS-18) because retry may fail",
        },
      ],
    },
    {
      name: "bounds a multiline comment to the source snippet width",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        "/* Long comment\r\n   1234567890123456789012345678901234567890123456789012345678901234567890 */",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet:
            "/* Long comment 1234567890123456789012345678901234567890123456789012345678901234…",
        },
      ],
    },
    {
      name: "ignores comment markers in string literals",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source: "const heading = '// A string';",
      expected: [],
    },
    {
      name: "does not read JavaScript comments in a TypeScript check",
      bindings: [BINDING],
      file: repoPathSchema.parse("src/build-order.js"),
      source: "// An explanation\nconst order = 1;",
      expected: [],
    },
    {
      name: "reports a TODO only to the binding whose tracker does not match",
      bindings: [
        BINDING,
        {
          ...BINDING,
          address: "prose-in-code#other-comment",
          settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(TEAM-\d+\)$/] } },
        } satisfies CheckBinding,
      ],
      file: SOURCE_FILE,
      source: "// TODO(OPS-18)",
      expected: [
        {
          file: SOURCE_FILE,
          check: "prose-in-code#other-comment",
          anchor: { line: 1, column: 0 },
          snippet: "// TODO(OPS-18)",
        },
      ],
    },
    {
      name: "reports malformed Vitest options and webpack annotations",
      bindings: [BINDING],
      file: SOURCE_FILE,
      source:
        '// \u0040vitest-environment-options { "url": "https://example.test" }\n// \u0040vitest-environment-options { explains why }\n/* webpackChunkName: explains why */',
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "// \u0040vitest-environment-options { explains why }",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "/* webpackChunkName: explains why */",
        },
      ],
    },
  ])("$name", ({ bindings, file, source, expected }) => {
    assert(parsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings,
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/prose-in-code/comment-prose/prose-in-code.ts",
          bindings,
          check: prepared.value,
        },
      ],
      parse: parsePort.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(expected);
  });
});
