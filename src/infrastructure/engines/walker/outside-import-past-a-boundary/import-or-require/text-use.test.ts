import { expect, it, vi } from "vitest";

import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { editionSchema } from "../../../../content-files/edition.ts";
import type { ReportConfinedUse } from "../../runner/pieces/confinement.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import {
  defaultTypeScriptModules,
  type SyntaxNode,
} from "../../runner/toolchain/typescript-parse.ts";
import { createTextReader, type ImportSide } from "./text-use.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();

const binding: CheckBinding = {
  address: "text-past-its-reader#parse-or-stringify",
  engine: "walker",
  ruleSet: "hone",
  anchor: { kind: "file" },
  settings: {},
  pieceRoot: "/install",
  edition: editionSchema.parse("4"),
  settingValues: {},
};

it.each([
  {
    found: "JSON's parse and stringify",
    source: "JSON.parse(a);\nJSON.stringify(b);\n",
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 0,
          evidence: { snippet: "text parsed or built outside its adapter: JSON.parse" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 15,
          evidence: { snippet: "text parsed or built outside its adapter: JSON.stringify" },
        },
      ],
    ],
  },
  {
    found: "JSON reached by a string member, a passed reference and globalThis",
    source: 'JSON["parse"](a);\nitems.map(JSON.stringify);\nglobalThis.JSON.parse(c);\n',
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 0,
          evidence: { snippet: 'text parsed or built outside its adapter: JSON["parse"]' },
        },
      ],
      [
        {
          bindings: [binding],
          position: 28,
          evidence: { snippet: "text parsed or built outside its adapter: JSON.stringify" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 45,
          evidence: { snippet: "text parsed or built outside its adapter: globalThis.JSON.parse" },
        },
      ],
    ],
  },
  {
    found: "parse and stringify taken out of JSON",
    source: "const { parse, stringify: write } = JSON;\n",
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 8,
          evidence: { snippet: "text parsed or built outside its adapter: parse" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 15,
          evidence: { snippet: "text parsed or built outside its adapter: stringify: write" },
        },
      ],
    ],
  },
  {
    found: "Node's path module",
    source: 'import path from "node:path";\npath.parse(p);\n',
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 30,
          evidence: { snippet: "text parsed or built outside its adapter: path.parse" },
        },
      ],
    ],
  },
  {
    found: "a default, namespace, default-as and require import",
    source:
      'import Y from "yaml";\nimport * as T from "toml";\nimport { default as J } from "json5";\nimport R = require("ini");\nY.parse(a);\nT.stringify(b);\nJ.parse(c);\nR.parse(d);\n',
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 114,
          evidence: { snippet: "text parsed or built outside its adapter: Y.parse" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 126,
          evidence: { snippet: "text parsed or built outside its adapter: T.stringify" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 142,
          evidence: { snippet: "text parsed or built outside its adapter: J.parse" },
        },
      ],
      [
        {
          bindings: [binding],
          position: 154,
          evidence: { snippet: "text parsed or built outside its adapter: R.parse" },
        },
      ],
    ],
  },
  {
    found: "a named verb called above its import, beside another named import",
    source:
      'write(a);\nimport { stringify as write, parseDocument } from "yaml";\nparseDocument(b);\n',
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 0,
          evidence: { snippet: "text parsed or built outside its adapter: write" },
        },
      ],
    ],
  },
  {
    found: "a use split over lines",
    source: "JSON\n  .parse(a);\n",
    side: "outside",
    expected: [
      [
        {
          bindings: [binding],
          position: 0,
          evidence: { snippet: "text parsed or built outside its adapter: JSON   .parse" },
        },
      ],
    ],
  },
  {
    found: "another member taken out of an outside module",
    source: 'import YAML from "yaml";\nconst { load } = YAML;\n',
    side: "outside",
    expected: [],
  },
  {
    found: "a JSON member of a receiver other than globalThis",
    source: "anything.JSON.parse(a);\n",
    side: "outside",
    expected: [],
  },
  {
    found: "a member of globalThis other than JSON",
    source: "globalThis.other.parse(a);\n",
    side: "outside",
    expected: [],
  },
  {
    found: "a globalThis of our own",
    source: "export const f = (globalThis: Own) => globalThis.JSON.parse(a);\n",
    side: "outside",
    expected: [],
  },
  {
    found: "types that name an imported verb",
    source:
      'import { parse } from "yaml";\nexport type P = typeof parse;\nexport type L = typeof parse.length;\n',
    side: "outside",
    expected: [],
  },
  {
    found: "a parameter that shadows an outside import",
    source: 'import path from "node:path";\nexport const f = (path: Paths) => path.parse("a");\n',
    side: "outside",
    expected: [],
  },
  {
    found: "a receiver of our own that is not JSON",
    source: "items.parse(a);\nvalue.stringify(b);\n",
    side: "outside",
    expected: [],
  },
  {
    found: "an inline type import",
    source: 'import { type parse } from "yaml";\nparse(a);\n',
    side: "outside",
    expected: [],
  },
  {
    found: "our own module's JSON and parse",
    source:
      'import { JSON } from "./own-json.ts";\nimport { parse } from "./own.ts";\nJSON.parse(a);\nparse(b);\n',
    side: "ours",
    expected: [],
  },
] as const)("reports $expected.length uses for $found", ({ source, side, expected }) => {
  const sourceFile = syntaxApi.createSourceFile(
    "src/domain/order.ts",
    source,
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const report = vi.fn<ReportConfinedUse>();
  const { readNode } = createTextReader({
    parties: [{ binding, packageNames: [], reading: "every-form" }],
    role: "domain",
    testFile: "skipped",
    syntaxApi,
    sourceFile,
    report,
    declarationsOf: sourceValueLookupOf({ syntaxApi, sourceFile }),
    mapSpecifierToSide: vi.fn<(specifier: string) => ImportSide>().mockReturnValue(side),
  });
  const read = (node: SyntaxNode): void => {
    readNode(node);
    node.forEachChild(read);
  };

  read(sourceFile);

  expect(report.mock.calls).toEqual(expected);
});

it.each([
  { place: "an adapter", role: "adapters", testFile: "skipped", reports: 0 },
  { place: "a root", role: "root", testFile: "skipped", reports: 0 },
  { place: "a domain test", role: "domain", testFile: "eligible", reports: 0 },
  { place: "a file in no layer", role: undefined, testFile: "skipped", reports: 1 },
] as const)("reports $reports JSON.stringify calls in $place", ({ role, testFile, reports }) => {
  const sourceFile = syntaxApi.createSourceFile(
    "src/order.ts",
    "JSON.stringify(order);\n",
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const report = vi.fn<ReportConfinedUse>();
  const { readNode } = createTextReader({
    parties: [{ binding, packageNames: [], reading: "every-form" }],
    role,
    testFile,
    syntaxApi,
    sourceFile,
    report,
    declarationsOf: sourceValueLookupOf({ syntaxApi, sourceFile }),
    mapSpecifierToSide: vi.fn<(specifier: string) => ImportSide>(),
  });
  const read = (node: SyntaxNode): void => {
    readNode(node);
    node.forEachChild(read);
  };

  read(sourceFile);

  expect(report).toHaveBeenCalledTimes(reports);
});

it.each([
  {
    place: "a file with no outside import and no JSON",
    source: "items.parse(a);\nconst value = other(b);\n",
    side: "outside",
    lookups: 0,
  },
  {
    place: "a file that imports only our own modules",
    source:
      'import { parse } from "./own.ts";\nimport own = require("./own.ts");\nparse(a);\nown.parse(b);\n',
    side: "ours",
    lookups: 0,
  },
  {
    place: "a file that imports another name from outside",
    source: 'import { join } from "node:path";\njoin(a);\n',
    side: "outside",
    lookups: 0,
  },
  {
    place: "a file that imports parse from outside",
    source: 'import { parse } from "yaml";\nother(a);\nparse(b);\n',
    side: "outside",
    lookups: 1,
  },
  {
    place: "a file that uses JSON",
    source: "other(a);\nJSON.parse(b);\n",
    side: "outside",
    lookups: 2,
  },
] as const)("looks up $lookups names in $place", ({ source, side, lookups }) => {
  const sourceFile = syntaxApi.createSourceFile(
    "src/domain/order.ts",
    source,
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const declarationsOf = vi.fn<(node: SyntaxNode) => readonly SyntaxNode[]>().mockReturnValue([]);
  const { readNode } = createTextReader({
    parties: [{ binding, packageNames: [], reading: "every-form" }],
    role: "domain",
    testFile: "skipped",
    syntaxApi,
    sourceFile,
    report: vi.fn<ReportConfinedUse>(),
    declarationsOf,
    mapSpecifierToSide: vi.fn<(specifier: string) => ImportSide>().mockReturnValue(side),
  });
  const read = (node: SyntaxNode): void => {
    readNode(node);
    node.forEachChild(read);
  };

  read(sourceFile);

  expect(declarationsOf).toHaveBeenCalledTimes(lookups);
});

it("reads a JavaScript module's imports and parameters", () => {
  const sourceFile = syntaxApi.createSourceFile(
    "src/domain/order.mjs",
    'import { parse } from "yaml";\nimport YAML from "yaml";\nexport const f = (JSON) => JSON.parse(t);\nparse(a);\nYAML.parse(b);\n',
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const report = vi.fn<ReportConfinedUse>();
  const { readNode } = createTextReader({
    parties: [{ binding, packageNames: [], reading: "every-form" }],
    role: "domain",
    testFile: "skipped",
    syntaxApi,
    sourceFile,
    report,
    declarationsOf: sourceValueLookupOf({ syntaxApi, sourceFile }),
    mapSpecifierToSide: vi.fn<(specifier: string) => ImportSide>().mockReturnValue("outside"),
  });
  const read = (node: SyntaxNode): void => {
    readNode(node);
    node.forEachChild(read);
  };

  read(sourceFile);

  expect(report.mock.calls).toEqual([
    [
      {
        bindings: [binding],
        position: 97,
        evidence: { snippet: "text parsed or built outside its adapter: parse" },
      },
    ],
    [
      {
        bindings: [binding],
        position: 107,
        evidence: { snippet: "text parsed or built outside its adapter: YAML.parse" },
      },
    ],
  ]);
});
