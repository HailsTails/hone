import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./clock-sources.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = repoPathOf("src/clock-source.ts");
const ADDRESS: CheckAddressText = "date-used-directly#clock-sources";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const DATE_NOW = "Date" + ".now()";
const NEW_DATE = "new" + " Date";
const LINE_COMMENT = "/" + "/";
const BLOCK_OPEN = "/" + "*";
const BLOCK_CLOSE = "*" + "/";
const PERFORMANCE_NOW = "performance" + ".now()";
const HRTIME = "process" + ".hrtime";
const SET_TIMEOUT = "set" + "Timeout";
const SET_INTERVAL = "set" + "Interval";
const SET_IMMEDIATE = "set" + "Immediate";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-17",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "clock-sources.ts" },
};
const EDITION_TWO_CLAUSE: CheckBinding = { ...CLAUSE, edition: editionOf("2") };

const selectionFor = (request: {
  readonly file: WalkerFile["file"];
  readonly binding: CheckBinding;
}) => {
  const preparing = check.prepare({
    bindings: [request.binding],
    repository: {
      files: [request.file],
      exists: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [] },
    },
    syntaxApi: SYNTAX_API,
  });
  assert(preparing.outcome === "ok");
  const readText = vi.fn<WalkerFile["readText"]>();
  const selected = preparing.value.prepareFile({ file: request.file, readText });
  return { selected, readText };
};

const hitsFor = (request: { readonly source: string; readonly binding: CheckBinding }) => {
  const { selected } = selectionFor({ file: FILE, binding: request.binding });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  return selected.value
    .begin({
      sourceFile: SYNTAX_API.createSourceFile(
        FILE,
        request.source,
        SYNTAX_API.ScriptTarget.Latest,
        true,
      ),
      anchorAt: vi.fn(),
    })
    .finish();
};

describe("CD-17 clock observations on code text", () => {
  it("returns all CRLF line findings in order with one hit per line and full uncollapsed snippets", () => {
    const source = `  const first = ${NEW_DATE}().getTime();\r\n  ${DATE_NOW}; ${NEW_DATE}();\r\n  const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   ${DATE_NOW};  \r\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const first = ${NEW_DATE}().getTime();`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${DATE_NOW}; ${NEW_DATE}();`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   ${DATE_NOW};`,
      },
    ]);
  });

  it("reports construction without parentheses and does not read comment or string contents as code", () => {
    const source = `${LINE_COMMENT} ${DATE_NOW}\nconst literal = "${NEW_DATE}";\nconst constructor = ${NEW_DATE};\n${BLOCK_OPEN} ${DATE_NOW} ${BLOCK_CLOSE}\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `const constructor = ${NEW_DATE};`,
      },
    ]);
  });

  it("does not report a clock read written inside a plain string literal", () => {
    const source = `const note = "${DATE_NOW}";\nconst quoted = '${NEW_DATE}()';\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([]);
  });

  it("does not report a clock read written inside template literal text", () => {
    const source = `const plain = \`${DATE_NOW}\`;\nconst around = \`at \${label} ${NEW_DATE}() done\`;\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([]);
  });

  it("still reports a clock read inside a template substitution", () => {
    const source = `const stamped = \`at \${${DATE_NOW}} done\`;\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const stamped = \`at \${${DATE_NOW}} done\`;`,
      },
    ]);
  });

  it("keeps exact-spelling gaps and accepts an injected clock", () => {
    const source = `Date.now ( );\nnew\tDate();\nDate();\n${PERFORMANCE_NOW};\nclock.now();\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([]);
  });

  it("at edition 2 reports each line that reads or waits on the current time", () => {
    const source = `const startedAt = ${PERFORMANCE_NOW};\nconst high = ${HRTIME}.bigint();\n${SET_TIMEOUT}(done, 10);\nconst ticker = ${SET_INTERVAL}(tick, 10);\n${SET_IMMEDIATE}(done);\nconst stampedAt = ${NEW_DATE}();\nconst bare = ${NEW_DATE};\n`;

    const hits = hitsFor({ source, binding: EDITION_TWO_CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const startedAt = ${PERFORMANCE_NOW};`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `const high = ${HRTIME}.bigint();`,
      },
      { check: ADDRESS, anchor: { line: 3, column: 0 }, snippet: `${SET_TIMEOUT}(done, 10);` },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `const ticker = ${SET_INTERVAL}(tick, 10);`,
      },
      { check: ADDRESS, anchor: { line: 5, column: 0 }, snippet: `${SET_IMMEDIATE}(done);` },
      {
        check: ADDRESS,
        anchor: { line: 6, column: 0 },
        snippet: `const stampedAt = ${NEW_DATE}();`,
      },
      { check: ADDRESS, anchor: { line: 7, column: 0 }, snippet: `const bare = ${NEW_DATE};` },
    ]);
  });

  it("at edition 2 leaves a Date built from a value, a parsed date and a timer on a receiver", () => {
    const source = `const parsed = ${NEW_DATE}(request.text);\nconst spaced = ${NEW_DATE}( stamp );\nconst read = Date.parse(request.text);\nsocket.${SET_TIMEOUT}(1000);\n`;

    const hits = hitsFor({ source, binding: EDITION_TWO_CLAUSE });

    expect(hits).toEqual([]);
  });

  it("at edition 2 leaves a timer name written straight before a colon, as a member or a key", () => {
    const source = `  readonly ${SET_TIMEOUT}: (run: () => void, wait: number) => void;\n  readonly ${SET_INTERVAL}?: (run: () => void, wait: number) => void;\n  ${SET_IMMEDIATE}: (run) => queue.push(run),\n`;

    const hits = hitsFor({ source, binding: EDITION_TWO_CLAUSE });

    expect(hits).toEqual([]);
  });

  it("at edition 2 still reports a timer name used as a reference, a shorthand key, an import or a ternary branch", () => {
    const source = `const later = ${SET_TIMEOUT};\nconst ports = { ${SET_INTERVAL} };\nimport { ${SET_IMMEDIATE} } from "node:timers";\nconst wait = ready ? ${SET_TIMEOUT} : skip;\nconst other = ready ? skip : ${SET_TIMEOUT};\n`;

    const hits = hitsFor({ source, binding: EDITION_TWO_CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const later = ${SET_TIMEOUT};`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `const ports = { ${SET_INTERVAL} };`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `import { ${SET_IMMEDIATE} } from "node:timers";`,
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `const wait = ready ? ${SET_TIMEOUT} : skip;`,
      },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: `const other = ready ? skip : ${SET_TIMEOUT};`,
      },
    ]);
  });

  it("at edition 1 still reports a Date built from a value and leaves the other clock reads", () => {
    const source = `const parsed = ${NEW_DATE}(request.text);\nconst startedAt = ${PERFORMANCE_NOW};\n${SET_TIMEOUT}(done, 10);\n`;

    const hits = hitsFor({ source, binding: CLAUSE });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const parsed = ${NEW_DATE}(request.text);`,
      },
    ]);
  });

  it("never reads the file text itself for an eligible file", () => {
    const binding = CLAUSE;

    const { selected, readText } = selectionFor({ file: FILE, binding });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind: "syntax", begin: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/clock.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "ordinary TSX source",
      fileName: "src/Clock.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "test source",
      fileName: "src/clock.test.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "declaration source",
      fileName: "src/clock.d.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "physical script member",
      fileName: "scripts/clock.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "non-TypeScript union input",
      fileName: "src/clock.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves exact source membership for $name", ({ fileName, expected }) => {
    const file = repoPathSchema.parse(fileName);

    const { selected, readText } = selectionFor({ file, binding: CLAUSE });

    expect(selected).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});
