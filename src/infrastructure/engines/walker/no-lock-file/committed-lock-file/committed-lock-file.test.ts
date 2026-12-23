import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { DEPENDENCY_SECTIONS } from "../../runner/pieces/dependency-files.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./committed-lock-file.ts";

const MANIFEST = repoPathSchema.parse("packages/orders/package.json");
const ADDRESS = "no-lock-file#committed-lock-file";
const BINDING: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/no-lock-file/committed-lock-file",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "committed-lock-file.ts" },
};

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("committed-lock-file", () => {
  it("reports a package with dependencies and no tracked lock", () => {
    const source =
      '{\n  "private": true,\n  "dependencies": { "some-tool": "^1.2.3", "other-tool": "latest" }\n}';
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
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
        anchor: { line: 3, column: 2 },
        snippet: '"dependencies"',
      },
    ]);
  });

  it("passes a manifest covered by a tracked root workspace lock", () => {
    const source =
      '{ "private": true, "dependencies": { "some-tool": "1.2.3", "other-tool": "npm:@scope/tool@4.5.6" }, "scripts": { "check": "pnpm run lint" } }';
    assert(loadedParse.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST, repoPathSchema.parse("pnpm-lock.yaml")],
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([]);
  });

  it("anchors a missing lock to non-empty dev dependencies when dependencies is empty", () => {
    const source = '{\n  "dependencies": {},\n  "devDependencies": { "some-tool": "1.2.3" }\n}';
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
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
        anchor: { line: 3, column: 2 },
        snippet: '"devDependencies"',
      },
    ]);
  });

  it.each(DEPENDENCY_SECTIONS)(
    "reports a package declaring only %s and no tracked lock",
    (section) => {
      const source = `{ "${section}": { "some-tool": "1.2.3" } }`;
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
            modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
            bindings: [BINDING],
            check: prepared.value,
          },
        ],
        parse: loadedParse.value,
        escapes: [],
      });

      assert(observed.outcome === "ok");
      expect(observed.value.hits).toHaveLength(1);
    },
  );

  it("passes peer ranges without requiring a lock", () => {
    const source = '{ "peerDependencies": { "react": "^19.0.0" } }';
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([]);
  });

  const missingLock = [
    { file: MANIFEST, check: ADDRESS, anchor: { line: 1, column: 2 }, snippet: '"dependencies"' },
  ];
  it.each([
    { path: "packages/pnpm-lock.yaml", expected: [] },
    { path: "packages/orders/package-lock.json", expected: [] },
    { path: "packages/order/pnpm-lock.yaml", expected: missingLock },
    { path: "packages/orders/tools/pnpm-lock.yaml", expected: missingLock },
  ])("applies ancestry for a lock at $path", ({ path, expected }) => {
    const source = '{ "dependencies": { "some-tool": "1.2.3" } }';
    assert(loadedParse.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST, repoPathSchema.parse(path)],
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(expected);
  });

  it("passes a published dependency range when a lock is tracked", () => {
    const source = '{ "dependencies": { "react": "^19.0.0" } }';
    assert(loadedParse.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [MANIFEST, repoPathSchema.parse("pnpm-lock.yaml")],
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
          modulePath: "/install/walker/no-lock-file/committed-lock-file/committed-lock-file.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([]);
  });
});
