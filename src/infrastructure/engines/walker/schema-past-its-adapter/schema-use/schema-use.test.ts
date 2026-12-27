import { assert, it, expect } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { editionSchema } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { check } from "../../outside-import-past-a-boundary/import-or-require/import-boundaries.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { SCHEMA_CHECK } from "./schema-use.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();
const outside = "outside-import-past-a-boundary#import-or-require";
const anchor = { line: 1, column: 0 };
const schemaOrder = {
  check: SCHEMA_CHECK,
  anchor,
  snippet: "schema import outside its adapter: order-schema",
};
const schemaZod = {
  check: SCHEMA_CHECK,
  anchor,
  snippet: "schema import outside its adapter: zod",
};
const outsideOrder = {
  check: outside,
  anchor,
  snippet: "outside import: order-schema — use its adapter",
  specifics: { "outside-party": { dependency: "order-schema" } },
};
const outsideZod = {
  check: outside,
  anchor,
  snippet: "outside import: zod — use its adapter",
  specifics: { "outside-party": { dependency: "zod" } },
};

const edition = editionSchema.parse("4");
const schema: CheckBinding = {
  address: SCHEMA_CHECK,
  engine: "walker",
  ruleSet: "hone",
  anchor: { kind: "file" },
  settings: {},
  pieceRoot: "/install",
  edition,
  settingValues: { schemaLibraries: { kind: "text-list", value: ["order-schema"] } },
};
const imported: CheckBinding = {
  ...schema,
  address: outside,
  settingValues: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
};

it.each([
  { selection: "schema", bindings: [schema], expected: [schemaOrder, schemaZod] },
  { selection: "both", bindings: [schema, imported], expected: [outsideOrder, outsideZod] },
])(
  "reports each added or built-in schema library once with $selection selected",
  ({ bindings, expected }) => {
    const file = repoPathSchema.parse("src/order.ts");
    const folder = repoPathSchema.parse("src");
    const prepared = check.createPreparedCheck({
      bindings,
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      layers: [{ name: "domain", role: "domain", folders: [folder], reaches: [] }],
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = 'import "order-schema"; import "zod";';
    const selected = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const sourceFile = syntaxApi.createSourceFile(
      file,
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const { readNode, readHits } = selected.value.createObservers({
      sourceFile,
      createAnchor: () => anchor,
    });
    assert.isDefined(readNode);

    sourceFile.forEachChild((node) => readNode({ node }));
    const hits = readHits();

    expect(hits).toEqual(expected);
  },
);
