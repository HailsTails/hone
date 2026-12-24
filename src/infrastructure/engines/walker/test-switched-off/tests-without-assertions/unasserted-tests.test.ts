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
import { check } from "./unasserted-tests.ts";

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("tests without assertions", () => {
  it("takes a call to a name the team lists as an assertion, and still reports a test with none", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/order.test.ts");
    const binding: CheckBinding = {
      address: "test-switched-off#tests-without-assertions",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/test-switched-off/tests-without-assertions",
      settingValues: { assertionNames: { kind: "text-list", value: ["checkTotal"] } },
      edition: FIRST_EDITION,
      settings: { module: "unasserted-tests.ts" },
    };
    const source =
      'it("totals", () => {\n  checkTotal(sumOrder([2, 3]));\n});\nit("logs", () => {\n  console.log(sumOrder([2, 3]));\n});\n';
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/test-switched-off/unasserted-tests.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      {
        file,
        check: binding.address,
        anchor: { line: 4, column: 0 },
        snippet: 'it("logs", () => { console.log(sumOrder([2, 3])); })',
      },
    ]);
  });

  it("takes a dotted listed name only for calls through that path, not every call on its root", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/order.test.ts");
    const binding: CheckBinding = {
      address: "test-switched-off#tests-without-assertions",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/test-switched-off/tests-without-assertions",
      settingValues: { assertionNames: { kind: "text-list", value: ["ctx.check"] } },
      edition: FIRST_EDITION,
      settings: { module: "unasserted-tests.ts" },
    };
    const source =
      'it("checks", (ctx) => {\n  ctx.check(sumOrder([1])).equals(1);\n});\nit("logs", (ctx) => {\n  ctx.log(sumOrder([1]));\n});\n';
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/test-switched-off/unasserted-tests.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      {
        file,
        check: binding.address,
        anchor: { line: 4, column: 0 },
        snippet: 'it("logs", (ctx) => { ctx.log(sumOrder([1])); })',
      },
    ]);
  });

  it("reports a test whose options skip nothing, and leaves one whose options skip it", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/order.test.ts");
    const binding: CheckBinding = {
      address: "test-switched-off#tests-without-assertions",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/test-switched-off/tests-without-assertions",
      settingValues: { assertionNames: { kind: "text-list", value: [] } },
      edition: FIRST_EDITION,
      settings: { module: "unasserted-tests.ts" },
    };
    const source =
      'it("runs", { skip: false }, () => {\n  sumOrder([1]);\n});\nit("skipped", { skip: true }, () => {\n  sumOrder([1]);\n});\n';
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/test-switched-off/unasserted-tests.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      {
        file,
        check: binding.address,
        anchor: { line: 1, column: 0 },
        snippet: 'it("runs", { skip: false }, () => { sumOrder([1]); })',
      },
    ]);
  });

  it("refuses a binding that carries no assertionNames value, naming the setting", () => {
    assert(parsed.outcome === "ok");
    const binding: CheckBinding = {
      address: "test-switched-off#tests-without-assertions",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/test-switched-off/tests-without-assertions",
      settingValues: {},
      edition: FIRST_EDITION,
      settings: { module: "unasserted-tests.ts" },
    };

    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/install/walker/test-switched-off/tests-without-assertions",
        check: "test-switched-off#tests-without-assertions",
        setting: "assertionNames",
        settingKind: "text-list",
      },
    });
  });
});
