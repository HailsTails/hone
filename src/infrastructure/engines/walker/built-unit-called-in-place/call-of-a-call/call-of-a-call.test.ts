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
import { check } from "./call-of-a-call.ts";

const TEST_FILE = repoPathSchema.parse("src/orders.test.ts");
const BINDING: CheckBinding = {
  address: "built-unit-called-in-place#call-of-a-call",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/built-unit-called-in-place/call-of-a-call",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "call-of-a-call.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("call of a call", () => {
  it("flags immediate calls after construction with an object literal", () => {
    const source = "checkoutOf({ clock })({ order });\n(anotherOf(1, ({ clock })))(order);";
    assert(loadedParse.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [TEST_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const observed = observeWalkerFile({
      file: { file: TEST_FILE, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: TEST_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 0 },
        snippet: "checkoutOf",
      },
      {
        file: TEST_FILE,
        check: BINDING.address,
        anchor: { line: 2, column: 1 },
        snippet: "anotherOf",
      },
    ]);
  });

  it("passes a named unit, variable and array arguments and immediately invoked functions", () => {
    const source =
      'const checkout = checkoutOf({ clock });\ncheckout(order);\ncheckoutOf(ports)(order);\nit.each([1])("order", () => {});\n(() => run())();';
    assert(loadedParse.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [TEST_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const observed = observeWalkerFile({
      file: { file: TEST_FILE, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });

  it("reports the innermost immediate construction once in a chain", () => {
    const source = "checkoutOf({ clock })({ order })(item);";
    assert(loadedParse.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [TEST_FILE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const observed = observeWalkerFile({
      file: { file: TEST_FILE, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: TEST_FILE,
        check: BINDING.address,
        anchor: { line: 1, column: 0 },
        snippet: "checkoutOf",
      },
    ]);
  });

  it("flags construction in production source files", () => {
    const file = repoPathSchema.parse("src/orders.ts");
    const source = "checkoutOf({ clock })(order);";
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
      { file: file, check: BINDING.address, anchor: { line: 1, column: 0 }, snippet: "checkoutOf" },
    ]);
  });

  it.each(["src/orders.d.ts", "dist/orders.ts"])("skips %s", (name) => {
    const file = repoPathSchema.parse(name);
    const source = "checkoutOf({ clock })(order);";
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
