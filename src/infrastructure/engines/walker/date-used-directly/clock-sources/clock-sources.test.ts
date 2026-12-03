import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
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

const prepareCheck = (request: {
  readonly file: WalkerFile["file"];
  readonly binding: CheckBinding;
}) =>
  check.prepare({
    bindings: [request.binding],
    repository: {
      files: [request.file],
      exists: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [] },
    },
    syntaxApi: SYNTAX_API,
  });

describe("CD-17 existing raw clock observations", () => {
  it("returns all CRLF line findings in order with one hit per line and full uncollapsed snippets", () => {
    const preparing = prepareCheck({ file: FILE, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    const prepared = preparing.value;
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `  const first = ${NEW_DATE}().getTime();\r\n  ${DATE_NOW}; ${NEW_DATE}();\r\n  const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   ${DATE_NOW};  \r\n`,
    });

    expect(prepared.prepareFile({ file: FILE, readText })).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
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
        ],
      },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(prepared.finish()).toEqual({ outcome: "ok", value: [] });
  });

  it("retains comment and string false positives and construction without parentheses", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `${LINE_COMMENT} ${DATE_NOW}\nconst literal = "${NEW_DATE}";\nconst constructor = ${NEW_DATE};\n`,
    });

    const preparing = prepareCheck({ file: FILE, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    expect(preparing.value.prepareFile({ file: FILE, readText })).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: `${LINE_COMMENT} ${DATE_NOW}`,
          },
          {
            check: ADDRESS,
            anchor: { line: 2, column: 0 },
            snippet: `const literal = "${NEW_DATE}";`,
          },
          {
            check: ADDRESS,
            anchor: { line: 3, column: 0 },
            snippet: `const constructor = ${NEW_DATE};`,
          },
        ],
      },
    });
  });

  it("keeps exact-spelling gaps and accepts an injected clock without syntax", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `Date.now ( );\nnew\tDate();\nDate();\n${PERFORMANCE_NOW};\nclock.now();\n`,
    });

    const preparing = prepareCheck({ file: FILE, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    expect(preparing.value.prepareFile({ file: FILE, readText })).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
    expect(readText).toHaveBeenCalledTimes(1);
  });

  it("at edition 2 reports each line that reads or waits on the current time", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `const startedAt = ${PERFORMANCE_NOW};\nconst high = ${HRTIME}.bigint();\n${SET_TIMEOUT}(done, 10);\nconst ticker = ${SET_INTERVAL}(tick, 10);\n${SET_IMMEDIATE}(done);\nconst stampedAt = ${NEW_DATE}();\nconst bare = ${NEW_DATE};\n`,
    });
    const binding: CheckBinding = { ...CLAUSE, edition: editionOf("2") };

    const preparing = prepareCheck({ file: FILE, binding });
    assert(preparing.outcome === "ok");
    const observed = preparing.value.prepareFile({ file: FILE, readText });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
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
        ],
      },
    });
  });

  it("at edition 2 leaves a Date built from a value, a parsed date and a timer on a receiver", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `const parsed = ${NEW_DATE}(request.text);\nconst spaced = ${NEW_DATE}( stamp );\nconst read = Date.parse(request.text);\nsocket.${SET_TIMEOUT}(1000);\n`,
    });
    const binding: CheckBinding = { ...CLAUSE, edition: editionOf("2") };

    const preparing = prepareCheck({ file: FILE, binding });
    assert(preparing.outcome === "ok");
    const observed = preparing.value.prepareFile({ file: FILE, readText });

    expect(observed).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });

  it("at edition 2 leaves a timer name written straight before a colon, as a member or a key", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `  readonly ${SET_TIMEOUT}: (run: () => void, wait: number) => void;\n  readonly ${SET_INTERVAL}?: (run: () => void, wait: number) => void;\n  ${SET_IMMEDIATE}: (run) => queue.push(run),\n`,
    });
    const binding: CheckBinding = { ...CLAUSE, edition: editionOf("2") };
    const preparing = prepareCheck({ file: FILE, binding });
    assert(preparing.outcome === "ok");

    const observed = preparing.value.prepareFile({ file: FILE, readText });

    expect(observed).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });

  it("at edition 2 still reports a timer name used as a reference, a shorthand key, an import or a ternary branch", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `const later = ${SET_TIMEOUT};\nconst ports = { ${SET_INTERVAL} };\nimport { ${SET_IMMEDIATE} } from "node:timers";\nconst wait = ready ? ${SET_TIMEOUT} : skip;\nconst other = ready ? skip : ${SET_TIMEOUT};\n`,
    });
    const binding: CheckBinding = { ...CLAUSE, edition: editionOf("2") };
    const preparing = prepareCheck({ file: FILE, binding });
    assert(preparing.outcome === "ok");

    const observed = preparing.value.prepareFile({ file: FILE, readText });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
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
        ],
      },
    });
  });

  it("at edition 1 still reports a Date built from a value and leaves the other clock reads", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: `const parsed = ${NEW_DATE}(request.text);\nconst startedAt = ${PERFORMANCE_NOW};\n${SET_TIMEOUT}(done, 10);\n`,
    });

    const preparing = prepareCheck({ file: FILE, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    const observed = preparing.value.prepareFile({
      file: FILE,
      readText,
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: `const parsed = ${NEW_DATE}(request.text);`,
          },
        ],
      },
    });
  });

  it("propagates an eligible cached read failure without successful empty observations", () => {
    const readFailure: RunnerFailure = {
      kind: "file-unreadable",
      file: FILE,
      detail: "unreadable clock source",
    };
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "failed", error: readFailure });

    const preparing = prepareCheck({ file: FILE, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    expect(preparing.value.prepareFile({ file: FILE, readText })).toEqual({
      outcome: "failed",
      error: readFailure,
    });
    expect(readText).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
      readCount: 0,
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
      readCount: 0,
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/clock.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
      readCount: 1,
    },
    {
      name: "ordinary TSX source",
      fileName: "src/Clock.tsx",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
      readCount: 1,
    },
    {
      name: "test source",
      fileName: "src/clock.test.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
      readCount: 1,
    },
    {
      name: "declaration source",
      fileName: "src/clock.d.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
      readCount: 1,
    },
    {
      name: "physical script member",
      fileName: "scripts/clock.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
      readCount: 1,
    },
    {
      name: "non-TypeScript union input",
      fileName: "src/clock.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
      readCount: 0,
    },
  ])("preserves exact source membership for $name", ({ fileName, expected, readCount }) => {
    const file = repoPathSchema.parse(fileName);
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: "const now = clock.now();" });

    const preparing = prepareCheck({ file, binding: CLAUSE });
    assert(preparing.outcome === "ok");
    expect(preparing.value.prepareFile({ file, readText })).toEqual(expected);
    expect(readText).toHaveBeenCalledTimes(readCount);
  });
});
