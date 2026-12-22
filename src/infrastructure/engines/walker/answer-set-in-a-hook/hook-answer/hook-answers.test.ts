import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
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

describe("answers set in a hook", () => {
  it.each<{
    readonly name: string;
    readonly file: RepoPath;
    readonly edition: "1" | "2";
    readonly source: string;
    readonly expected: readonly CheckHit[];
  }>([
    {
      name: "reports return values and implementations set inside lifecycle callbacks",
      edition: "1",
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
      edition: "1",
      file: SOURCE_FILE,
      source:
        "afterEach(() => stub.mockReset());\nit('runs', () => { stub.mockReturnValue('order'); });",
      expected: [],
    },
    {
      name: "reports a stub created with an implementation inside a hook",
      edition: "1",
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
      edition: "1",
      file: SOURCE_FILE,
      source: "beforeEach(() => { stub = vi.fn(); });",
      expected: [],
    },
    {
      name: "caps a multiline stub answer at eighty characters",
      edition: "1",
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
      name: "reports a file it is handed outside the declared test suffixes",
      edition: "1",
      file: repoPathSchema.parse("src/order.check.ts"),
      source: "beforeEach(() => stub.mockReturnValue('order'));",
      expected: [
        {
          file: repoPathSchema.parse("src/order.check.ts"),
          check: BINDING.address,
          anchor: { line: 1, column: 17 },
          snippet: "stub.mockReturnValue('order')",
        },
      ],
    },
    {
      name: "leaves named callbacks outside the inline hook check",
      edition: "1",
      file: SOURCE_FILE,
      source: "const prepare = () => stub.mockReturnValue('order');\nbeforeEach(prepare);",
      expected: [],
    },
    {
      name: "passes an asserted factory at edition 1",
      edition: "1",
      file: SOURCE_FILE,
      source: "beforeEach(() => vi!.fn(() => 'x'));",
      expected: [],
    },
    {
      name: "reports an asserted factory at edition 2",
      edition: "2",
      file: SOURCE_FILE,
      source: "beforeEach(() => vi!.fn(() => 'x'));",
      expected: [
        {
          file: SOURCE_FILE,
          check: BINDING.address,
          anchor: { line: 1, column: 17 },
          snippet: "vi!.fn(() => 'x')",
        },
      ],
    },
  ])("$name", async ({ file, source, expected, edition }) => {
    const parsePort = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(parsePort.outcome === "ok");
    const selectedEdition = createEdition(edition);
    assert(selectedEdition.outcome === "ok");
    const binding = { ...BINDING, edition: selectedEdition.value };
    const prepared = check.createCheck({
      bindings: [binding],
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
          bindings: [binding],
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
