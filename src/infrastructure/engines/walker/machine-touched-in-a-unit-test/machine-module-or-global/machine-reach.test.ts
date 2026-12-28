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
import { check } from "./machine-reach.ts";

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("machine reach in a unit test", () => {
  it("reports an outside package the settings add to the machine, and its subpaths", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/store.test.ts");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "text-list", value: ["pg"] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
    };
    const source =
      'import { Client } from "pg";\nimport { Pool } from "pg/lib";\nimport { pgTable } from "pgx";';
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
          modulePath: "/install/walker/machine-touched-in-a-unit-test/machine-reach.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        applicable: [binding.address],
        inapplicable: [],
        nativeExceptions: [],
        hits: [
          {
            file,
            check: binding.address,
            anchor: { line: 1, column: 0 },
            snippet: 'import { Client } from "pg";',
          },
          {
            file,
            check: binding.address,
            anchor: { line: 2, column: 0 },
            snippet: 'import { Pool } from "pg/lib";',
          },
        ],
      },
    });
  });

  it("keeps reporting imports of modules the mock does not replace", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/store.test.ts");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "text-list", value: ["pg"] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
    };
    const source =
      'vi.mock("pg");\nimport { Client } from "pg";\nimport { Pool } from "pg/lib";\nvi.mock("sqlite");\nimport { DatabaseSync } from "node:sqlite";';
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
          modulePath: "/install/walker/machine-touched-in-a-unit-test/machine-reach.ts",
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
        anchor: { line: 3, column: 0 },
        snippet: 'import { Pool } from "pg/lib";',
      },
      {
        file,
        check: binding.address,
        anchor: { line: 5, column: 0 },
        snippet: 'import { DatabaseSync } from "node:sqlite";',
      },
    ]);
  });

  it("leaves out a global vi.stubGlobal names as text, reached directly or through a global receiver, and no other", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/store.test.ts");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "text-list", value: [] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
    };
    const source =
      'vi.stubGlobal("fetch", () => "stubbed");\nawait fetch("https://example.com");\nwindow.fetch("https://example.com");\nglobalThis.fetch("https://example.com");\nspy.stubGlobal("WebSocket", () => "stubbed");\nnew WebSocket("wss://example.com");\nvi.stubEnv("EventSource", "stubbed");\nnew EventSource("/events");\nvi.stubGlobal(XMLHttpRequest, () => "stubbed");\nnew XMLHttpRequest();';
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
          modulePath: "/install/walker/machine-touched-in-a-unit-test/machine-reach.ts",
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
        anchor: { line: 6, column: 0 },
        snippet: 'new WebSocket("wss://example.com")',
      },
      {
        file,
        check: binding.address,
        anchor: { line: 8, column: 0 },
        snippet: 'new EventSource("/events")',
      },
      {
        file,
        check: binding.address,
        anchor: { line: 10, column: 0 },
        snippet: "new XMLHttpRequest()",
      },
    ]);
  });

  it("reports a module both built in and listed once, matches mocks across the node scheme, and reaches globals through self", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/store.test.ts");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "text-list", value: ["fs"] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
    };
    const source =
      'import "fs";\nvi.mock("node:net");\nimport "net";\nvi.mock("dns");\nimport "node:dns";\nself.fetch("u");';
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
          modulePath: "/install/walker/machine-touched-in-a-unit-test/machine-reach.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      { file, check: binding.address, anchor: { line: 1, column: 0 }, snippet: 'import "fs";' },
      { file, check: binding.address, anchor: { line: 6, column: 0 }, snippet: 'self.fetch("u")' },
    ]);
  });

  it("reports a machine module in a file it is handed under a declared integration suffix", () => {
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse("src/store.slow.test.ts");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "text-list", value: [] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
    };
    const source = 'import { readFileSync } from "node:fs";';
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["slow"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/machine-touched-in-a-unit-test/machine-reach.ts",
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
        snippet: source,
      },
    ]);
  });

  it("refuses to prepare when the binding holds no text-list machinePackages, naming the check", () => {
    assert(parsed.outcome === "ok");
    const binding: CheckBinding = {
      address: "machine-touched-in-a-unit-test#machine-module-or-global",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
      settingValues: { machinePackages: { kind: "pattern-list", value: [] } },
      edition: FIRST_EDITION,
      settings: { module: "machine-reach.ts" },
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
        pieceRoot: "/install/walker/machine-touched-in-a-unit-test/machine-module-or-global",
        check: "machine-touched-in-a-unit-test#machine-module-or-global",
        settingKind: "text-list",
        setting: "machinePackages",
      },
    });
  });
});
