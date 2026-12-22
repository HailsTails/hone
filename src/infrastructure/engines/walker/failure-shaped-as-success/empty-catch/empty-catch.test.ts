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
import { check, mapArgumentToCallbackBody } from "./empty-catch.ts";

const TEST_FILE = repoPathSchema.parse("src/orders.test.ts");
const BINDING: CheckBinding = {
  address: "failure-shaped-as-success#empty-catch",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/failure-shaped-as-success/empty-catch",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "empty-catch.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("empty catch", () => {
  it("finds catch clauses and empty promise rejection callbacks", () => {
    const source =
      'try { save(); } catch (error) { /* ignored */ }\nload().catch(() => {});\nload()["then"](useOrder, function () {});';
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
        anchor: { line: 1, column: 16 },
        snippet: "catch",
      },
      { file: TEST_FILE, check: BINDING.address, anchor: { line: 2, column: 7 }, snippet: "catch" },
      { file: TEST_FILE, check: BINDING.address, anchor: { line: 3, column: 7 }, snippet: "then" },
    ]);
  });

  it("passes a nonempty handler, a handler reference and an empty success callback", () => {
    const source =
      "try { save(); } catch { return failure; }\nload().catch(toFailure);\nload().then(() => {});\nload().then(useOrder, () => failure);";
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

  it("finds an empty rejection handler accessed by a string in production code", () => {
    const file = repoPathSchema.parse("src/orders.ts");
    const source = 'load()["catch"](() => {});';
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
      { file: file, check: BINDING.address, anchor: { line: 1, column: 7 }, snippet: "catch" },
    ]);
  });

  it.each(["dist/orders.ts", "src/orders.d.ts"])("skips %s", (name) => {
    const file = repoPathSchema.parse(name);
    const source = "load().catch(() => {});";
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

describe("mapArgumentToCallbackBody", () => {
  it.each([
    { handler: "() => {}", callbackBody: "empty" },
    { handler: "function () {}", callbackBody: "empty" },
    { handler: "() => { log(); }", callbackBody: "written" },
    { handler: "() => failure", callbackBody: "written" },
    { handler: "toFailure", callbackBody: "written" },
  ])("reads $handler as a $callbackBody callback", ({ handler, callbackBody }) => {
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;
    const tree = syntaxApi.createSourceFile(
      "orders.ts",
      `load().catch(${handler});`,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = tree.statements;
    assert(statement !== undefined);
    assert(syntaxApi.isExpressionStatement(statement));
    assert(syntaxApi.isCallExpression(statement.expression));
    const [argument] = statement.expression.arguments;

    const read = mapArgumentToCallbackBody({ syntaxApi, argument });

    expect(read).toBe(callbackBody);
  });

  it("reads a missing handler as a written callback", () => {
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;

    const read = mapArgumentToCallbackBody({ syntaxApi, argument: undefined });

    expect(read).toBe("written");
  });
});
