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
import { check } from "./debugger-statement.ts";

const SOURCE_FILE = repoPathSchema.parse("src/orders.ts");
const BINDING: CheckBinding = {
  address: "process-global-used-in-place#debugger-statement",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/process-global-used-in-place/debugger-statement",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "debugger-statement.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("the debugger statement check", () => {
  it("anchors each debugger statement at its keyword", () => {
    const source = "debugger;\nfunction run() {\n  debugger;\n}";
    assert(loadedParse.outcome === "ok");

    const prepared = check.createPreparedCheck({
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
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 0 },
        snippet: "debugger",
      },
      {
        file: SOURCE_FILE,
        check: BINDING.address,
        anchor: { line: 3, column: 2 },
        snippet: "debugger",
      },
    ]);
  });

  it("passes property names and quoted text that do not pause execution", () => {
    const source = 'const settings = { debugger: false };\nconst label = "debugger";';
    assert(loadedParse.outcome === "ok");

    const prepared = check.createPreparedCheck({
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
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });

  it("scans test sources", () => {
    const file = repoPathSchema.parse("src/orders.test.mts");
    const source = "debugger;";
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
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      { file: file, check: BINDING.address, anchor: { line: 1, column: 0 }, snippet: "debugger" },
    ]);
  });

  it("skips generated files", () => {
    const file = repoPathSchema.parse("dist/orders.ts");
    const source = "debugger;";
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
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });

  it("skips declaration files", () => {
    const file = repoPathSchema.parse("src/orders.d.cts");
    const source = "debugger;";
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
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });
});
