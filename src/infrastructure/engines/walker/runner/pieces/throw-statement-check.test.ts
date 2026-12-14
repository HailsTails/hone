import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { throwStatementCheck } from "./throw-statement-check.ts";
import { textsDisk } from "./walker-disk.ts";

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const BINDING: CheckBinding = {
  address: "throw-or-catch-in-a-test#throw-statement",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/repo/pieces/throw-statement",
  checkSettings: {},
  edition: FIRST_EDITION,
  settings: { module: "throws-in-tests.ts" },
};

describe("throwStatementCheck", () => {
  it.each<{ readonly scope: "test" | "production"; readonly path: string }>([
    { scope: "test", path: "src/orders.ts" },
    { scope: "production", path: "src/orders.test.ts" },
    { scope: "production", path: "src/orders.spec.ts" },
    { scope: "production", path: "src/orders.spec.mts" },
  ])("skips $path when checking $scope scope", ({ scope, path }) => {
    const file = repoPathSchema.parse(path);
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;
    const piece = throwStatementCheck(scope);
    const prepared = piece.createCheck({
      bindings: [BINDING],
      repository: {
        files: [file],
        readPresence: () => "present",
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: "throw new Error('missing');" }),
    });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "skipped" },
    });
  });

  it.each<{ readonly scope: "test" | "production"; readonly path: string }>([
    { scope: "test", path: "src/orders.test.ts" },
    { scope: "production", path: "src/orders.mts" },
    { scope: "production", path: "src/orders.ts" },
  ])(
    "observes a throw at its keyword with a bounded snippet in $scope scope",
    ({ scope, path }) => {
      const file = repoPathSchema.parse(path);
      const source =
        'throw new Error(\r\n  "1234567890123456789012345678901234567890123456789012345678901234567890",\r\n);';
      assert(loadedParse.outcome === "ok");
      const { syntaxApi } = loadedParse.value;
      const piece = throwStatementCheck(scope);
      const prepared = piece.createCheck({
        bindings: [BINDING],
        repository: {
          files: [file],
          readPresence: () => "present",
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
          disk: textsDisk({ root: "/repo", texts: {} }),
          testFiles: {
            suffixes: ["test", "spec"],
            folders: [],
            integrationSuffixes: ["integration"],
          },
        },
        syntaxApi,
      });
      assert(prepared.outcome === "ok");
      const selected = prepared.value.createFileCheck({
        file,
        readText: () => ({ outcome: "ok", value: source }),
      });
      assert(selected.outcome === "ok");
      assert(selected.value.kind === "syntax");
      const tree = syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true);
      const [node] = tree.statements;
      assert(node !== undefined);
      const observations = selected.value.createObservers({
        sourceFile: tree,
        createAnchor: () => ({ line: 1, column: 0 }),
      });
      assert.isDefined(observations.readNode);
      observations.readNode({ node });

      const finishedObservations = observations.readHits();

      expect(finishedObservations).toEqual([
        {
          check: BINDING.address,
          anchor: { line: 1, column: 0 },
          snippet:
            'throw new Error( "12345678901234567890123456789012345678901234567890123456789012…',
        },
      ]);
    },
  );

  it.each<{ readonly scope: "test" | "production"; readonly path: string; readonly kind: string }>([
    { scope: "test", path: "src/orders.check.ts", kind: "syntax" },
    { scope: "test", path: "src/__tests__/orders.ts", kind: "syntax" },
    { scope: "test", path: "src/orders.test.ts", kind: "skipped" },
    { scope: "production", path: "src/orders.check.mts", kind: "skipped" },
    { scope: "production", path: "src/__tests__/orders.ts", kind: "skipped" },
    { scope: "production", path: "src/orders.spec.ts", kind: "syntax" },
  ])(
    "prepares $path as $kind in $scope scope under the declared test files",
    ({ scope, path, kind }) => {
      const file = repoPathSchema.parse(path);
      assert(loadedParse.outcome === "ok");
      const { syntaxApi } = loadedParse.value;
      const prepared = throwStatementCheck(scope).createCheck({
        bindings: [BINDING],
        repository: {
          files: [file],
          readPresence: () => "present",
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
          disk: textsDisk({ root: "/repo", texts: {} }),
          testFiles: {
            suffixes: ["check"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        },
        syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const preparedFile = prepared.value.createFileCheck({
        file,
        readText: () => ({ outcome: "ok", value: "" }),
      });

      expect(preparedFile).toMatchObject({ outcome: "ok", value: { kind } });
    },
  );
});
