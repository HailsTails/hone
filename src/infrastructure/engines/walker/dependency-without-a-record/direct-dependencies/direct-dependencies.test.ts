import { assert, describe, expect, it } from "vitest";

import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./direct-dependencies.ts";

const MANIFEST = repoPathSchema.parse("packages/orders/package.json");
const ADDRESS = "dependency-without-a-record#direct-dependencies";
const MODULE_PATH =
  "/install/walker/dependency-without-a-record/direct-dependencies/direct-dependencies.ts";
const BINDING: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/dependency-without-a-record/direct-dependencies",
  checkSettings: {},
  edition: FIRST_EDITION,
  settings: { module: "direct-dependencies.ts" },
};
const TEST_FILES: TestFiles = {
  suffixes: ["test", "spec"],
  folders: [],
  integrationSuffixes: ["integration"],
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("direct-dependencies", () => {
  it("reports each dependency once per manifest at its first listing, naming the package an npm alias stands for", () => {
    const source =
      '{\n  "dependencies": { "zod": "4.1.0", "tool": "npm:@scope/tool@4.5.6" },\n  "devDependencies": { "zod": "4.1.0" },\n  "peerDependencies": { "react": "^19.0.0" },\n  "optionalDependencies": { "fsevents": "2.3.3" },\n  "overrides": { "lodash": "4.17.21" },\n  "bundledDependencies": ["left-pad"]\n}';
    assert(loadedParse.outcome === "ok");
    const prepared = check.prepare({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST],
        exists: () => "present",
        disk: textsDisk({ root: "/repo", texts: { [MANIFEST]: source } }),
        testFiles: TEST_FILES,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: MANIFEST, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: MODULE_PATH, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 2, column: 20 },
        snippet: '"zod": "4.1.0"',
        specifics: { "outside-party": "zod" },
      },
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 2, column: 36 },
        snippet: '"tool": "npm:@scope/tool@4.5.6"',
        specifics: { "outside-party": "@scope/tool" },
      },
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 5, column: 28 },
        snippet: '"fsevents": "2.3.3"',
        specifics: { "outside-party": "fsevents" },
      },
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 4, column: 24 },
        snippet: '"react": "^19.0.0"',
        specifics: { "outside-party": "react" },
      },
    ]);
  });

  it("passes a package whose own manifest the repository tracks", () => {
    const source = '{ "dependencies": { "@acme/domain": "^1.0.0" } }';
    const member = repoPathSchema.parse("packages/domain/package.json");
    assert(loadedParse.outcome === "ok");
    const prepared = check.prepare({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST, member],
        exists: () => "present",
        disk: textsDisk({
          root: "/repo",
          texts: { [MANIFEST]: source, [member]: '{ "name": "@acme/domain" }' },
        }),
        testFiles: TEST_FILES,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: MANIFEST, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: MODULE_PATH, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([]);
  });

  it("passes a workspace version and a local path to a tracked folder, and reports a path to none", () => {
    const source =
      '{\n  "dependencies": {\n    "x": "workspace:@acme/y@*",\n    "shared": "file:../libs/common",\n    "local": "link:./local",\n    "gone": "file:../missing",\n    "outside": "file:../../../outside"\n  }\n}';
    const shared = repoPathSchema.parse("packages/libs/common/index.ts");
    const local = repoPathSchema.parse("packages/orders/local/a.ts");
    const rootFolder = repoPathSchema.parse("outside/a.ts");
    assert(loadedParse.outcome === "ok");
    const prepared = check.prepare({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST, shared, local, rootFolder],
        exists: () => "present",
        disk: textsDisk({ root: "/repo", texts: { [MANIFEST]: source } }),
        testFiles: TEST_FILES,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: MANIFEST, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: MODULE_PATH, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 6, column: 4 },
        snippet: '"gone": "file:../missing"',
        specifics: { "outside-party": "gone" },
      },
      {
        file: MANIFEST,
        check: ADDRESS,
        anchor: { line: 7, column: 4 },
        snippet: '"outside": "file:../../../outside"',
        specifics: { "outside-party": "outside" },
      },
    ]);
  });

  it.each([
    { reading: "cannot read", texts: {}, kind: "file-unreadable" },
    { reading: "cannot parse", texts: { [MANIFEST]: "{" }, kind: "file-unparseable" },
  ])("fails naming a tracked manifest it $reading", ({ texts, kind }) => {
    assert(loadedParse.outcome === "ok");

    const prepared = check.prepare({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST],
        exists: () => "present",
        disk: textsDisk({ root: "/repo", texts }),
        testFiles: TEST_FILES,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });

    expect(prepared).toMatchObject({ outcome: "failed", error: { kind, file: MANIFEST } });
  });
});
