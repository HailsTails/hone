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
import { check } from "./hook-answers.ts";

const SOURCE_FILE = repoPathSchema.parse("src/read-order.test.ts");
const BINDING: CheckBinding = {
  address: "answer-set-in-a-hook#hook-answer",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/answer-set-in-a-hook/hook-answer",
  checkSettings: {},
  edition: FIRST_EDITION,
  settings: { module: "hook-answers.ts" },
};

const parsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("answers set in a hook", () => {
  it.each([
    {
      name: "reports return values and implementations set inside lifecycle callbacks",
      file: SOURCE_FILE,
      source:
        "beforeEach(() => {\n  stub.mockResolvedValue('order');\n});\nafterEach(() => {\n  stub.mockImplementation(() => 'next');\n});",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 2 },
          snippet: "stub.mockResolvedValue('order')",
        },
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 5, column: 2 },
          snippet: "stub.mockImplementation(() => 'next')",
        },
      ],
    },
    {
      name: "passes a plain afterEach reset and an answer that a test supplies",
      file: SOURCE_FILE,
      source:
        "afterEach(() => stub.mockReset());\nit('runs', () => { stub.mockReturnValue('order'); });",
      expected: [],
    },
    {
      name: "reports a stub created with an implementation inside a hook",
      file: SOURCE_FILE,
      source: "beforeEach(() => { stub = vi.fn(() => 'x'); });",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 26 },
          snippet: "vi.fn(() => 'x')",
        },
      ],
    },
    {
      name: "passes a stub declaration without an implementation",
      file: SOURCE_FILE,
      source: "beforeEach(() => { stub = vi.fn(); });",
      expected: [],
    },
    {
      name: "caps a multiline stub answer at eighty characters",
      file: SOURCE_FILE,
      source:
        'beforeEach(() => {\r\n  stub.mockReturnValue(\r\n    "1234567890123456789012345678901234567890123456789012345678901234",\r\n  );\r\n});',
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 2, column: 2 },
          snippet:
            'stub.mockReturnValue( "123456789012345678901234567890123456789012345678901234567…',
        },
      ],
    },
    {
      name: "skips a suffix outside the test-file scope",
      file: repoPathSchema.parse("src/order.check.ts"),
      source: "beforeEach(() => stub.mockReturnValue('order'));",
      expected: [],
    },
    {
      name: "leaves named callbacks outside the inline hook check",
      file: SOURCE_FILE,
      source: "const prepare = () => stub.mockReturnValue('order');\nbeforeEach(prepare);",
      expected: [],
    },
  ])("$name", ({ file, source, expected }) => {
    assert(parsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [BINDING],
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
          modulePath: "/install/walker/answer-set-in-a-hook/hook-answer/hook-answers.ts",
          bindings: [BINDING],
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

describe("the repository's declared test files", () => {
  it.each([
    { fileName: "src/order.spec.ts", kind: "syntax" },
    { fileName: "src/__tests__/order.ts", kind: "syntax" },
    { fileName: "src/order.test.ts", kind: "skipped" },
  ])("prepares $fileName as $kind under spec and __tests__", ({ fileName, kind }) => {
    const file = repoPathSchema.parse(fileName);
    assert(parsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [BINDING],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["spec"],
          folders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: "" }),
    });

    expect(preparedFile).toMatchObject({ outcome: "ok", value: { kind } });
  });
});
