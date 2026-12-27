import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { editionSchema, FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { DEPENDENCY_SECTIONS } from "../../runner/pieces/dependency-files.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./version-selector.ts";

const MANIFEST = repoPathSchema.parse("packages/orders/package.json");
const WORKFLOW = repoPathSchema.parse(".github/workflows/ci.yml");
const WORKSPACE = repoPathSchema.parse("pnpm-workspace.yaml");
const ADDRESS = "floating-version#version-selector";
const SECOND_EDITION = editionSchema.parse("2");
const BINDING: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/floating-version/version-selector",
  settingValues: {},
  edition: SECOND_EDITION,
  settings: { module: "version-selector.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("version-selector", () => {
  it.each([
    {
      name: "reports private runtime dependency ranges and tags",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source:
        '{\n  "private": true,\n  "dependencies": {\n    "some-tool": "^1.2.3",\n    "other-tool": "latest"\n  }\n}',
      expected: [
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 4, column: 4 },
          snippet: '"some-tool": "^1.2.3"',
        },
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 5, column: 4 },
          snippet: '"other-tool": "latest"',
        },
      ],
    },
    {
      name: "passes exact versions",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source:
        '{ "private": true, "dependencies": { "some-tool": "1.2.3", "other-tool": "npm:@scope/tool@4.5.6" }, "scripts": { "check": "pnpm run lint" } }',
      expected: [],
    },
    {
      name: "passes local references, commit pins and prerelease versions",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source:
        '{"devDependencies":{"local":"file:../local","link":"link:../tool","workspace":"workspace:*","git":"git+https://example.test/tool#0123456789abcdef0123456789abcdef01234567","preview":"v1.2.3-rc.1+build","equal":"=1.2.3"}}',
      expected: [],
    },
    {
      name: "passes default and named catalog references in package manifests",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source:
        '{"private":true,"dependencies":{"default-tool":"catalog:","named-tool":"catalog:tools"}}',
      expected: [],
    },
    {
      name: "reports floating catalog declarations in both catalog forms",
      edition: SECOND_EDITION,
      file: WORKSPACE,
      source:
        "catalog:\n  fixed: 1.2.3\n  moving: ^1.2.3\ncatalogs:\n  tools:\n    fixed: 4.5.6\n    moving: latest\n",
      expected: [
        {
          file: WORKSPACE,
          check: ADDRESS,
          anchor: { line: 3, column: 2 },
          snippet: "moving: ^1.2.3",
        },
        {
          file: WORKSPACE,
          check: ADDRESS,
          anchor: { line: 7, column: 4 },
          snippet: "moving: latest",
        },
      ],
    },
    {
      name: "passes peer ranges",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source: '{ "peerDependencies": { "react": "^19.0.0" } }',
      expected: [],
    },
    {
      name: "passes a published dependency range",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source: '{ "dependencies": { "react": "^19.0.0" } }',
      expected: [],
    },
    {
      name: "flags a package manager major selector",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source: '{\n  "packageManager": "pnpm@10"\n}',
      expected: [
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 2, column: 2 },
          snippet: '"packageManager": "pnpm@10"',
        },
      ],
    },
    {
      name: "passes an exact package manager version with a hash suffix",
      edition: SECOND_EDITION,
      file: MANIFEST,
      source: '{ "packageManager": "pnpm@10.34.9+sha512.0123456789abcdef" }',
      expected: [],
    },
    {
      name: "reports a workflow action tag and runtime selector",
      edition: SECOND_EDITION,
      file: WORKFLOW,
      source: "- uses: actions/checkout@v4\n  node-version: lts\n- run: npx some-tool",
      expected: [
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "- uses: actions/checkout@v4",
        },
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 2, column: 0 },
          snippet: "node-version: lts",
        },
      ],
    },
    {
      name: "passes a pinned workflow action with a trailing comment on a CRLF line",
      edition: SECOND_EDITION,
      file: WORKFLOW,
      source: "- uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # pinned\r\n",
      expected: [],
    },
    {
      name: "passes an action commit and exact runtime while leaving matrix interpolation to review",
      edition: SECOND_EDITION,
      file: WORKFLOW,
      source:
        "- uses: actions/checkout@0123456789abcdef0123456789abcdef01234567\n  node-version: '22.18.0'\n  python-version: \u0024{{ matrix.python }}",
      expected: [],
    },
    {
      name: "reports a catalog reference in a package manifest at edition 1, as 3.1.0 did",
      edition: FIRST_EDITION,
      file: MANIFEST,
      source: '{"private":true,"dependencies":{"default-tool":"catalog:","fixed-tool":"1.2.3"}}',
      expected: [
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 1, column: 32 },
          snippet: '"default-tool": "catalog:"',
        },
      ],
    },
    {
      name: "reports a floating workflow tool at edition 1",
      edition: FIRST_EDITION,
      file: WORKFLOW,
      source: "- uses: actions/checkout@v4\n",
      expected: [
        {
          file: WORKFLOW,
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "- uses: actions/checkout@v4",
        },
      ],
    },
  ])("$name", ({ edition, file, source, expected }) => {
    assert(loadedParse.outcome === "ok");
    const binding = { ...BINDING, edition };
    const prepared = check.createPreparedCheck({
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
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/floating-version/version-selector/version-selector.ts",
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(expected);
  });

  it.each([
    {
      name: "a floating workspace catalog entry only to the edition 2 binding",
      file: WORKSPACE,
      source: "catalog:\n  moving: ^1.0.0\n",
      expected: [
        {
          file: WORKSPACE,
          check: ADDRESS,
          anchor: { line: 2, column: 2 },
          snippet: "moving: ^1.0.0",
        },
      ],
    },
    {
      name: "a manifest's catalog reference only to the edition 1 binding, and its range to both",
      file: MANIFEST,
      source: '{"private":true,"dependencies":{"default-tool":"catalog:","moving-tool":"^1.2.3"}}',
      expected: [
        {
          file: MANIFEST,
          check: "team#version-selector",
          anchor: { line: 1, column: 32 },
          snippet: '"default-tool": "catalog:"',
        },
        {
          file: MANIFEST,
          check: "team#version-selector",
          anchor: { line: 1, column: 58 },
          snippet: '"moving-tool": "^1.2.3"',
        },
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 1, column: 58 },
          snippet: '"moving-tool": "^1.2.3"',
        },
      ],
    },
  ])("bound at editions 1 and 2, gives $name", ({ file, source, expected }) => {
    assert(loadedParse.outcome === "ok");
    const bindings: readonly CheckBinding[] = [
      { ...BINDING, address: "team#version-selector", edition: FIRST_EDITION },
      BINDING,
    ];
    const prepared = check.createPreparedCheck({
      bindings,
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
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        {
          modulePath: "/install/walker/floating-version/version-selector/version-selector.ts",
          bindings,
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(expected);
  });

  it("leaves a workspace catalog unjudged at edition 1, as inapplicable and without parsing it", () => {
    assert(loadedParse.outcome === "ok");
    const firstEditionBinding = { ...BINDING, edition: FIRST_EDITION };
    const prepared = check.createPreparedCheck({
      bindings: [firstEditionBinding],
      repository: {
        files: [WORKSPACE],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: WORKSPACE,
        readText: () => ({ outcome: "ok", value: "catalog:\n  moving: [\n" }),
      },
      pieces: [
        {
          modulePath: "/install/walker/floating-version/version-selector/version-selector.ts",
          bindings: [firstEditionBinding],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        applicable: [],
        inapplicable: [ADDRESS],
        nativeExceptions: [],
      },
    });
  });

  it.each(DEPENDENCY_SECTIONS)(
    "reports a floating version in %s of a private package",
    (section) => {
      const source = `{\n  "private": true,\n  "${section}": {\n    "some-tool": "^1.2.3"\n  }\n}`;
      assert(loadedParse.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [BINDING],
        repository: {
          files: [MANIFEST],
          readPresence: () => "present",
          disk: textsDisk({ root: "/repo", texts: {} }),
          testFiles: {
            suffixes: ["test", "spec"],
            folders: [],
            integrationSuffixes: ["integration"],
          },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParse.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const observed = observeWalkerFile({
        file: { file: MANIFEST, readText: () => ({ outcome: "ok", value: source }) },
        pieces: [
          {
            modulePath: "/install/walker/floating-version/version-selector/version-selector.ts",
            bindings: [BINDING],
            check: prepared.value,
          },
        ],
        parse: loadedParse.value,
        escapes: [],
      });

      assert(observed.outcome === "ok");
      expect(observed.value.hits).toEqual([
        {
          file: MANIFEST,
          check: ADDRESS,
          anchor: { line: 4, column: 4 },
          snippet: '"some-tool": "^1.2.3"',
        },
      ]);
    },
  );
});
