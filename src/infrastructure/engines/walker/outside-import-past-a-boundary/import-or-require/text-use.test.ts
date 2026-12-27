import { expect, it, vi } from "vitest";

import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { editionSchema } from "../../../../content-files/edition.ts";
import type { ReportConfinedUse } from "../../runner/pieces/confinement.ts";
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

it("reports JSON and an outside library's parse or stringify, and leaves a parse of our own", () => {
  const source =
    'import * as YAML from "yaml";\nimport type { parse as p } from "zod";\nimport { stringify as write } from "toml";\nimport { parse } from "./own.ts";\nJSON.parse(a);\nYAML.parse(b);\nwrite(c);\nparse(d);\nYAML.load(e);\n';
  const sourceFile = syntaxApi.createSourceFile(
    "src/domain/order.ts",
    source,
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const report = vi.fn<ReportConfinedUse>();
  const mapSpecifierToSide = vi
    .fn<(specifier: string) => ImportSide>()
    .mockReturnValueOnce("outside")
    .mockReturnValueOnce("outside")
    .mockReturnValueOnce("ours");
  const { readNode } = createTextReader({
    parties: [{ binding, packageNames: [], reading: "every-form" }],
    role: "domain",
    testFile: "skipped",
    syntaxApi,
    sourceFile,
    report,
    mapSpecifierToSide,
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
        position: 146,
        evidence: { snippet: "text parsed or built outside its adapter: JSON.parse" },
      },
    ],
    [
      {
        bindings: [binding],
        position: 161,
        evidence: { snippet: "text parsed or built outside its adapter: YAML.parse" },
      },
    ],
    [
      {
        bindings: [binding],
        position: 176,
        evidence: { snippet: "text parsed or built outside its adapter: write" },
      },
    ],
  ]);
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
    mapSpecifierToSide: vi.fn<(specifier: string) => ImportSide>(),
  });
  const read = (node: SyntaxNode): void => {
    readNode(node);
    node.forEachChild(read);
  };

  read(sourceFile);

  expect(report).toHaveBeenCalledTimes(reports);
});
