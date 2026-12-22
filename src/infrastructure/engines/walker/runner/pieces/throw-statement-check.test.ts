import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { THROW_STATEMENT_PIECE } from "./throw-statement-check.ts";
import { textsDisk } from "./walker-disk.ts";

describe("THROW_STATEMENT_PIECE", () => {
  it.each(["src/orders.ts", "src/orders.mts", "src/orders.test.ts", "src/orders.spec.mts"])(
    "observes a throw at its keyword with a bounded snippet in %s",
    async (path) => {
      const installRoot = `${import.meta.dirname}/../../../../../..`;
      const loadedParse = await loadParsePort({
        peers: defaultTypeScriptPeers({ installRoot, installForm: "source" }),
      });
      const binding: CheckBinding = {
        address: "throw-or-catch-in-a-test#throw-statement",
        ruleSet: "hone",
        engine: "walker",
        anchor: { kind: "file" },
        pieceRoot: "/repo/pieces/throw-statement",
        settingValues: {},
        edition: FIRST_EDITION,
        settings: { module: "throws-in-tests.ts" },
      };
      const file = repoPathSchema.parse(path);
      const source =
        'throw new Error(\r\n  "1234567890123456789012345678901234567890123456789012345678901234567890",\r\n);';
      assert(loadedParse.outcome === "ok");
      const { syntaxApi } = loadedParse.value;
      const prepared = THROW_STATEMENT_PIECE.createPreparedCheck({
        bindings: [binding],
        repository: {
          files: [file],
          readPresence: () => "present",
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
          disk: textsDisk({ root: "/repo", texts: {} }),
          testFiles: DEFAULT_TEST_FILES,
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
      const createAnchor = () => ({ line: 1, column: 0 });
      const observations = selected.value.createObservers({ sourceFile: tree, createAnchor });
      assert.isDefined(observations.readNode);
      observations.readNode({ node });

      const finishedObservations = observations.readHits();

      expect(finishedObservations).toEqual([
        {
          check: binding.address,
          anchor: { line: 1, column: 0 },
          snippet:
            'throw new Error( "12345678901234567890123456789012345678901234567890123456789012…',
        },
      ]);
    },
  );
});
