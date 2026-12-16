import { assert, expect, it } from "vitest";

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
import { check } from "./object-type.ts";

it("anchors the object type keyword while allowing the same spelling as a property or string", async () => {
  const source =
    'type Input = { object: "object" };\nexport const use = (value: object): Input => ({ object: "object" });';
  const file = repoPathSchema.parse("src/orders.test.ts");
  const binding: CheckBinding = {
    address: "untyped-value#object-type",
    ruleSet: "hone",
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/install/walker/untyped-value/object-type",
    checkSettings: {},
    edition: FIRST_EDITION,
    settings: { module: "object-type.ts" },
  };
  const parse = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `${import.meta.dirname}/../../../../../..`,
      installForm: "source",
    }),
  });
  assert(parse.outcome === "ok");
  const prepared = check.createCheck({
    bindings: [binding],
    repository: {
      files: [file],
      readPresence: () => "present",
      disk: textsDisk({ root: "/repo", texts: {} }),
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: parse.value.syntaxApi,
  });
  assert(prepared.outcome === "ok");

  const observed = observeWalkerFile({
    file: { file, readText: () => ({ outcome: "ok", value: source }) },
    pieces: [{ modulePath: binding.pieceRoot, bindings: [binding], check: prepared.value }],
    parse: parse.value,
    escapes: [],
  });
  assert(observed.outcome === "ok");

  expect(observed.value.hits).toEqual([
    {
      file,
      check: "untyped-value#object-type",
      anchor: { line: 2, column: 27 },
      snippet: "object",
    },
  ]);
});
