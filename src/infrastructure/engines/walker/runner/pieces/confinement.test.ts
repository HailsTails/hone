import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { editionSchema, FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { check } from "../../process-global-used-in-place/direct-global-use/process-global-used-in-place.ts";
import { observeWalkerFile } from "../observe-walker-file.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import {
  createConfinedGlobalCallCheck,
  createConfinementCheck,
  mapMemberToConfinement,
  mapOutsideImportToBindings,
  mapSpecifierToConfinement,
  mapSpecifierToParty,
} from "./confinement.ts";
import { textsDisk } from "./walker-disk.ts";

it("reports dialogs only to edition two and passes ordinary globals to both bindings", async () => {
  const file = repoPathSchema.parse("src/read-settings.ts");
  const first: CheckBinding = {
    address: "process-global-used-in-place#direct-global-use",
    ruleSet: "hone",
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/install/walker/process-global-used-in-place/direct-global-use",
    settingValues: {},
    edition: FIRST_EDITION,
    settings: { module: "process-global-used-in-place.ts" },
  };
  const installRoot = `${import.meta.dirname}/../../../../../..`;
  const peers = defaultTypeScriptPeers({ installRoot, installForm: "source" });
  const parsed = await loadParsePort({ peers });

  const address = "process-global-used-in-place#browser-dialog";
  const later: CheckBinding = { ...first, address, edition: editionSchema.parse("2") };
  const source = "alert('check');\nconsole.log('ready');";
  const bindings = [first, later];
  assert(parsed.outcome === "ok");

  const prepared = check.createPreparedCheck({
    bindings,
    repository: {
      files: [file],
      readPresence: () => "present",
      disk: textsDisk({ root: "/repo", texts: {} }),
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: parsed.value.syntaxApi,
  });
  assert(prepared.outcome === "ok");
  const modulePath = `${first.pieceRoot}/process-global-used-in-place.ts`;
  const observed = observeWalkerFile({
    file: { file, readText: () => ({ outcome: "ok", value: source }) },
    pieces: [{ modulePath, bindings, check: prepared.value }],
    parse: parsed.value,
    escapes: [],
  });
  assert(observed.outcome === "ok");

  expect(observed.value.hits).toEqual([
    { file, check: later.address, anchor: { line: 1, column: 0 }, snippet: "alert" },
    { file, check: first.address, anchor: { line: 2, column: 0 }, snippet: "console.log" },
    { file, check: later.address, anchor: { line: 2, column: 0 }, snippet: "console.log" },
  ]);
});

it("names the binding whose additional calls setting is undeclared", async () => {
  const pieceRoot = "/rules/engines/walker/payment-outside-adapter/direct-call";
  const address = "payment-outside-adapter#direct-call";
  const binding: CheckBinding = {
    pieceRoot,
    address,
    engine: "walker",
    anchor: { kind: "file" },
    ruleSet: "hone",
    settings: { module: "calls.ts" },
    edition: FIRST_EDITION,
    settingValues: {},
  };
  const installRoot = `${import.meta.dirname}/../../../../../..`;
  const peers = defaultTypeScriptPeers({ installRoot, installForm: "source" });
  const parsed = await loadParsePort({ peers });
  assert(parsed.outcome === "ok");
  const check = createConfinedGlobalCallCheck({ name: "charge", setting: "extraCalls" });

  const prepared = check.createPreparedCheck({
    bindings: [binding],
    syntaxApi: parsed.value.syntaxApi,
    repository: {
      files: [],
      readPresence: () => "absent",
      disk: textsDisk({ root: "/repo", texts: {} }),
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
  });

  expect(prepared).toEqual({
    outcome: "failed",
    error: {
      kind: "setting-undeclared",
      pieceRoot,
      check: address,
      setting: "extraCalls",
      settingKind: "text-list",
    },
  });
});

it("holds a confined party even at a wrapping boundary", () => {
  const binding: CheckBinding = {
    address: "outside-import-past-a-boundary#import-or-require",
    ruleSet: "hone",
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/install",
    settingValues: {},
    edition: editionSchema.parse("4"),
    settings: {},
  };
  const parties = [
    { binding, packageNames: ["node:fs"], reading: "every-form" },
  ] satisfies Parameters<typeof mapOutsideImportToBindings>[0]["parties"];

  const confined = mapOutsideImportToBindings({ parties, party: "fs", role: "adapters" });
  const ordinary = mapOutsideImportToBindings({ parties, party: "zod", role: "root" });

  expect(confined).toEqual([binding]);
  expect(ordinary).toEqual([]);
});

describe("mapMemberToConfinement over every member but a named few", () => {
  it.each([
    { receiver: "process", name: "cwd", confinement: "confined" },
    { receiver: "process", name: undefined, confinement: "confined" },
    { receiver: "process", name: "env", confinement: "free" },
    { receiver: "process", name: "argv", confinement: "free" },
    { receiver: "console", name: "cwd", confinement: "free" },
  ])("gives $confinement for $receiver.$name", ({ receiver, name, confinement }) => {
    const party = { receiver: "process", members: { except: ["env", "argv"] } };

    const confined = mapMemberToConfinement({ receiver, name, party });

    expect(confined).toBe(confinement);
  });
});

it("reports a confined global called or constructed, directly or through a named receiver", async () => {
  const file = repoPathSchema.parse("src/store.ts");
  const binding: CheckBinding = {
    address: "machine-outside-adapter#network-global",
    ruleSet: "hone",
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/rules/engines/walker/machine-outside-adapter/network-global",
    settingValues: {},
    edition: FIRST_EDITION,
    settings: { module: "network-global.ts" },
  };
  const installRoot = `${import.meta.dirname}/../../../../../..`;
  const peers = defaultTypeScriptPeers({ installRoot, installForm: "source" });
  const parsed = await loadParsePort({ peers });
  const check = createConfinementCheck([
    {
      kind: "global-invocation",
      names: ["fetch", "WebSocket"],
      receivers: ["globalThis", "self"],
      introducedIn: "1",
    },
  ]);
  const source =
    "fetch(url);\nnew WebSocket(url);\nglobalThis.fetch(url);\nnew self.WebSocket(url);\nwindow.fetch(url);\nclient.fetch(url);\nconst read = (fetch: Fetch) => fetch(url);\nself.WebSocket;";
  assert(parsed.outcome === "ok");

  const prepared = check.createPreparedCheck({
    bindings: [binding],
    repository: {
      files: [file],
      readPresence: () => "present",
      disk: textsDisk({ root: "/repo", texts: {} }),
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: parsed.value.syntaxApi,
  });
  assert(prepared.outcome === "ok");
  const modulePath = `${binding.pieceRoot}/network-global.ts`;
  const observed = observeWalkerFile({
    file: { file, readText: () => ({ outcome: "ok", value: source }) },
    pieces: [{ modulePath, bindings: [binding], check: prepared.value }],
    parse: parsed.value,
    escapes: [],
  });
  assert(observed.outcome === "ok");

  expect(observed.value.hits).toEqual([
    { file, check: binding.address, anchor: { line: 1, column: 0 }, snippet: "fetch" },
    { file, check: binding.address, anchor: { line: 2, column: 4 }, snippet: "WebSocket" },
    { file, check: binding.address, anchor: { line: 3, column: 11 }, snippet: "fetch" },
    { file, check: binding.address, anchor: { line: 4, column: 9 }, snippet: "WebSocket" },
  ]);
});

const LISTED_BINDING: CheckBinding = {
  address: "machine-touched-in-a-unit-test#machine-module-or-global",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: {},
};

describe("mapSpecifierToConfinement over listed built-ins", () => {
  it.each([
    { specifier: "fs", packages: [], stdlib: [LISTED_BINDING] },
    { specifier: "node:fs", packages: [], stdlib: [LISTED_BINDING] },
    { specifier: "node:sqlite", packages: [], stdlib: [LISTED_BINDING] },
    { specifier: "sqlite", packages: [], stdlib: [] },
    { specifier: "node:path", packages: [], stdlib: [] },
    { specifier: "pg/pool", packages: [LISTED_BINDING], stdlib: [] },
  ])("confines $specifier as listed", ({ specifier, packages, stdlib }) => {
    const parties = [
      { binding: LISTED_BINDING, packageNames: ["pg"], reading: "every-form" },
    ] satisfies Parameters<typeof mapSpecifierToConfinement>[0]["parties"];
    const builtIns = { kind: "listed", names: ["fs"], schemeOnly: ["node:sqlite"] } as const;

    const confinement = mapSpecifierToConfinement({
      parties,
      reading: "every-form",
      builtIns,
      specifier,
    });

    expect(confinement).toEqual({ packages, stdlib });
  });

  it.each([
    { specifier: "node:path", stdlib: [LISTED_BINDING] },
    { specifier: "fs", stdlib: [] },
  ])("confines $specifier under the node scheme alone", ({ specifier, stdlib }) => {
    const parties = [
      { binding: LISTED_BINDING, packageNames: [], reading: "every-form" },
    ] satisfies Parameters<typeof mapSpecifierToConfinement>[0]["parties"];

    const confinement = mapSpecifierToConfinement({
      parties,
      reading: "every-form",
      builtIns: { kind: "node-scheme" },
      specifier,
    });

    expect(confinement).toEqual({ packages: [], stdlib });
  });
});

describe("mapSpecifierToParty", () => {
  it.each([
    { specifier: "node:fs", party: "fs" },
    { specifier: "fs/promises", party: "fs/promises" },
    { specifier: "node:sqlite", party: "node:sqlite" },
    { specifier: "sqlite", party: "sqlite" },
  ])("names $specifier as $party among listed built-ins", ({ specifier, party }) => {
    const builtIns = { kind: "listed", names: ["fs"], schemeOnly: ["node:sqlite"] } as const;

    const named = mapSpecifierToParty({ builtIns, specifier });

    expect(named).toBe(party);
  });

  it("names a node specifier by its bare name under the node scheme alone", () => {
    const specifier = "node:sqlite";

    const named = mapSpecifierToParty({ builtIns: { kind: "node-scheme" }, specifier });

    expect(named).toBe("sqlite");
  });
});
