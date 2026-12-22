import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./test-call-aliases.ts";

const TEST_FILE = repoPathSchema.parse("src/orders.test.ts");
const BINDING: CheckBinding = {
  address: "many-spellings-of-one-concept#test-call-aliases",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/many-spellings-of-one-concept/test-call-aliases",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "test-call-aliases.ts" },
};

describe("the test-call aliases check", () => {
  it.each([
    {
      name: "reports the tagged table form and a non-null root once each",
      file: TEST_FILE,
      source: "test.each`name | expected`('table', fn);\ntest!('case', fn);",
      hits: [
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "test",
        },
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "test",
        },
      ],
    },
    {
      name: 'passes an import that introduces no test alias in import type { test } from "vitest";\\ntest("case", fn);',
      file: TEST_FILE,
      source: 'import type { test } from "vitest";\ntest("case", fn);',
      hits: [],
    },
    {
      name: 'passes an import that introduces no test alias in import { type test } from "vitest";\\ntest("case", fn);',
      file: TEST_FILE,
      source: 'import { type test } from "vitest";\ntest("case", fn);',
      hits: [],
    },
    {
      name: 'passes an import that introduces no test alias in import * as v from "vitest";\\nv.test("case", fn);',
      file: TEST_FILE,
      source: 'import * as v from "vitest";\nv.test("case", fn);',
      hits: [],
    },
    {
      name: 'passes an import that introduces no test alias in import * as test from "vitest";\\ntest.it("case", fn);',
      file: TEST_FILE,
      source: 'import * as test from "vitest";\ntest.it("case", fn);',
      hits: [],
    },
    {
      name: 'passes an import that introduces no test alias in import test = require("vitest");\\ntest.it("case", fn);',
      file: TEST_FILE,
      source: 'import test = require("vitest");\ntest.it("case", fn);',
      hits: [],
    },
    {
      name: 'passes an import that introduces no test alias in import { expect as test } from "vitest";\\ntest(value);',
      file: TEST_FILE,
      source: 'import { expect as test } from "vitest";\ntest(value);',
      hits: [],
    },
    {
      name: "flags unbound aliases and anchors each call once at its root identifier",
      file: TEST_FILE,
      source:
        'test("order", () => {});\nsuite.skip("orders", () => {});\ntest.each([1])("order", () => {});',
      hits: [
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "test",
        },
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 0 },
          snippet: "suite",
        },
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "test",
        },
      ],
    },
    {
      name: "flags calls through Vitest imports even when aliases wrap member calls",
      file: TEST_FILE,
      source:
        'import { test, describe as suite } from "vitest";\n(test)["skip"]("x", () => {});\nsuite("x", () => {});',
      hits: [
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 1 },
          snippet: "test",
        },
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 3, column: 0 },
          snippet: "suite",
        },
      ],
    },
    {
      name: "passes the standard spellings and bindings from other modules",
      file: TEST_FILE,
      source:
        'import { suite } from "./tools.ts";\nimport { it, describe } from "vitest";\nsuite();\ndescribe("orders", () => it("sends", () => {}));',
      hits: [],
    },
    {
      name: "does not report a chained call when the test binding comes from another module",
      file: TEST_FILE,
      source: 'import { test } from "./tools.ts";\ntest.each([1])("x", fn);',
      hits: [],
    },
    {
      name: "passes locals and shadowing bindings and still flags the Vitest import outside the shadow",
      file: TEST_FILE,
      source:
        'import { test } from "vitest";\n{ suite(); const suite = prepareSuite(); }\nconst run = ({ test }: Tools) => test();\nconst work = () => { test(); function test() {} };\ntest("orders", () => {});',
      hits: [
        {
          file: TEST_FILE,
          check: BINDING.address,
          anchor: { line: 5, column: 0 },
          snippet: "test",
        },
      ],
    },
    {
      name: "reports a file it is handed outside the declared test suffixes",
      file: repoPathSchema.parse("src/orders.ts"),
      source: "test();",
      hits: [
        {
          file: repoPathSchema.parse("src/orders.ts"),
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet: "test",
        },
      ],
    },
  ])("$name", async ({ file, source, hits }) => {
    const loadedParse = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loadedParse.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath:
            "/install/walker/many-spellings-of-one-concept/test-call-aliases/test-call-aliases.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(hits);
  });
});
