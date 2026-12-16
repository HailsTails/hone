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
import { check } from "./positional-destructure.ts";

const SOURCE_FILE = repoPathSchema.parse("src/setup.ts");
const BINDING: CheckBinding = {
  address: "positional-parameters#positional-destructure",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/positional-parameters/positional-destructure",
  checkSettings: {},
  edition: FIRST_EDITION,
  settings: { module: "positional-destructure.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const DESTRUCTURE_ROWS = [
  {
    name: "six entries in a binding",
    source: "const [a, b, c, d, e, f] = row;",
    hits: [
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 6 },
        snippet: "[a, b, c, d, e, f]",
      },
    ],
  },
  {
    name: "six entries in a parameter",
    source: "const read = ([a, b, c, d, e, f]: Row) => a;",
    hits: [
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 14 },
        snippet: "[a, b, c, d, e, f]",
      },
    ],
  },
  {
    name: "five entries and a rest",
    source: "const [a, b, c, d, e, ...rest] = row;",
    hits: [
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 6 },
        snippet: "[a, b, c, d, e, ...rest]",
      },
    ],
  },
  {
    name: "five names and an object pattern as the sixth entry",
    source: "const [a, b, c, d, e, { named }] = row;",
    hits: [
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 6 },
        snippet: "[a, b, c, d, e, { named }]",
      },
    ],
  },
  { name: "five entries", source: "const [a, b, c, d, e] = row;", hits: [] },
  {
    name: "five entries over six slots with one skipped",
    source: "const [a, , b, c, d, e] = row;",
    hits: [],
  },
  { name: "six names read by key", source: "const { a, b, c, d, e, f } = row;", hits: [] },
  {
    name: "two nested patterns of three entries each",
    source: "const [[a, b, c], [d, e, f]] = rows;",
    hits: [],
  },
];

describe("the positional destructure check", () => {
  it.each(DESTRUCTURE_ROWS)("reports $name", ({ source, hits }) => {
    assert(loadedParse.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [BINDING],
      repository: {
        files: [SOURCE_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: SOURCE_FILE, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits, nativeExceptions: [], applicable: [BINDING.address], inapplicable: [] },
    });
  });

  it("refuses a binding whose check has no fixed maximum", () => {
    const unboundBinding: CheckBinding = {
      ...BINDING,
      address: "process-global-used-in-place#debugger-statement",
    };
    assert(loadedParse.outcome === "ok");

    const prepared = check.createCheck({
      bindings: [unboundBinding],
      repository: {
        files: [SOURCE_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/install/walker/positional-parameters/positional-destructure",
        detail: "process-global-used-in-place#debugger-statement has no fixed maximum of entries",
      },
    });
  });
});
