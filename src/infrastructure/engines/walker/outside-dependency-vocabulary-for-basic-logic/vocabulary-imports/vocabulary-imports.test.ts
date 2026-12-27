import { assert, describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./vocabulary-imports.ts";

const PARSED = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const BINDING: CheckBinding = {
  address: "outside-dependency-vocabulary-for-basic-logic#vocabulary-imports",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/vocabulary-imports",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "vocabulary-imports.ts" },
};

describe("vocabulary-imports", () => {
  it("reports an outside package at its specifier, and passes one the repository holds", () => {
    assert(PARSED.outcome === "ok");
    const paths = { order: "src/order.ts", manifest: "packages/ts-pattern/package.json" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.order, paths.manifest],
        readPresence: () => "present",
        disk: textsDisk({
          root: "/repo",
          texts: { "packages/ts-pattern/package.json": '{ "name": "ts-pattern" }' },
        }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source =
      'import { match } from "ts-pattern";\nimport { matchings } from "ts-pattern/matchings";\nimport { flow } from "lodash/fp";\n';

    const observed = observeWalkerFile({
      file: { file: paths.order, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        { modulePath: "/install/vocabulary.ts", bindings: [BINDING], check: prepared.value },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        applicable: [BINDING.address],
        inapplicable: [],
        nativeExceptions: [],
        hits: [
          {
            file: paths.order,
            check: BINDING.address,
            anchor: { line: 3, column: 21 },
            snippet: "imports an outside vocabulary for basic logic: lodash/fp",
          },
        ],
      },
    });
  });

  it.each([
    { name: "neverthrow", hits: 1 },
    { name: "ts-pattern", hits: 1 },
    { name: "fp-ts", hits: 1 },
    { name: "type-fest", hits: 1 },
    { name: "lodash", hits: 1 },
    { name: "zod", hits: 0 },
  ])("finds $hits in a file that imports $name", ({ name, hits }) => {
    assert(PARSED.outcome === "ok");
    const paths = { order: "src/order.ts" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.order],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = `import * as vocabulary from "${name}";\n`;

    const observed = observeWalkerFile({
      file: { file: paths.order, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        { modulePath: "/install/vocabulary.ts", bindings: [BINDING], check: prepared.value },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toHaveLength(hits);
  });

  it("reports an import for every check bound to it", () => {
    assert(PARSED.outcome === "ok");
    const paths = { order: "src/order.ts" };
    assert(areRepoPaths(paths));
    const team: CheckAddressText = "team-vocabulary#vocabulary-imports";
    const bindings: readonly CheckBinding[] = [BINDING, { ...BINDING, address: team }];
    const prepared = check.createPreparedCheck({
      bindings,
      repository: {
        files: [paths.order],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: paths.order,
        readText: () => ({ outcome: "ok", value: 'import _ from "lodash";\n' }),
      },
      pieces: [{ modulePath: "/install/vocabulary.ts", bindings, check: prepared.value }],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        applicable: [BINDING.address, team],
        inapplicable: [],
        nativeExceptions: [],
        hits: [
          {
            file: paths.order,
            check: BINDING.address,
            anchor: { line: 1, column: 14 },
            snippet: "imports an outside vocabulary for basic logic: lodash",
          },
          {
            file: paths.order,
            check: team,
            anchor: { line: 1, column: 14 },
            snippet: "imports an outside vocabulary for basic logic: lodash",
          },
        ],
      },
    });
  });

  it("skips a file in a generated folder", () => {
    assert(PARSED.outcome === "ok");
    const paths = { built: "dist/order.js" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.built],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: paths.built,
      readText: () => ({ outcome: "ok", value: 'import _ from "lodash";\n' }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it("passes a specifier worked out when the code runs", () => {
    assert(PARSED.outcome === "ok");
    const paths = { order: "src/order.ts" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.order],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: paths.order,
        readText: () => ({
          outcome: "ok",
          value: "export const load = (lodash: string) => import(lodash);\n",
        }),
      },
      pieces: [
        { modulePath: "/install/vocabulary.ts", bindings: [BINDING], check: prepared.value },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { applicable: [BINDING.address], inapplicable: [], nativeExceptions: [], hits: [] },
    });
  });
});
