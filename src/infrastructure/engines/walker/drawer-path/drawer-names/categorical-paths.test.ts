import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./categorical-paths.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const ADDRESS: CheckAddressText = "drawer-path#drawer-names";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-7",
  checkSettings: {},
  settings: { module: "categorical-paths.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("CD-7 existing categorical path checks", () => {
  it("loads the typescript line from the development install", () => {
    assert(
      loadedParsePort.outcome === "ok",
      "the typescript line loads from the development install",
    );

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("completes both filename and first-folder findings in order without reading content", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("src/common/helpers/types.ts");
    assert(file.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: file.value, detail: "unexpected read" },
    });

    const observation = prepared.value.createFileCheck({ file: file.value, readText });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: "forbidden categorical filename: types.ts",
          },
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: "forbidden categorical folder: common",
          },
        ],
      },
    });
    expect(readText).not.toHaveBeenCalled();

    const finished = prepared.value.readHits();

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it.each(["src/account-types.ts", "src/Types.ts", "src/types.tsx"])(
    "retains the exact filename gap for %s",
    (fileName) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", file, detail: "unexpected read" },
      });

      assert(loadedParsePort.outcome === "ok");
      const prepared = check.createCheck({
        bindings: [{ ...CLAUSE, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: {
            suffixes: ["test", "spec"],
            folders: [],
            integrationSuffixes: ["integration"],
          },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const fileCheck = prepared.value.createFileCheck({ file, readText });

      expect(fileCheck).toEqual({
        outcome: "ok",
        value: { kind: "complete", hits: [] },
      });
      expect(readText).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/types.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/types.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/types.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical filename: types.ts",
            },
          ],
        },
      },
    },
    {
      name: "physical script",
      fileName: "scripts/types.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical filename: types.ts",
            },
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: scripts",
            },
          ],
        },
      },
    },
    {
      name: "values folder",
      fileName: "src/values/money.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: values",
            },
          ],
        },
      },
    },
    {
      name: "root tests folder",
      fileName: "tests/money.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: tests",
            },
          ],
        },
      },
    },
    {
      name: "root test folder",
      fileName: "test/money.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: test",
            },
          ],
        },
      },
    },
    {
      name: "nested __tests__ folder",
      fileName: "src/__tests__/money.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: __tests__",
            },
          ],
        },
      },
    },
    {
      name: "scripts folder",
      fileName: "src/scripts/run.ts",
      expected: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: ADDRESS,
              anchor: { line: 1, column: 0 },
              snippet: "forbidden categorical folder: scripts",
            },
          ],
        },
      },
    },
    {
      name: "test source",
      fileName: "src/example.test.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
    },
    {
      name: "declaration source",
      fileName: "src/example.d.ts",
      expected: { outcome: "ok", value: { kind: "complete", hits: [] } },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/types.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves path-family eligibility and findings for $name", ({ fileName, expected }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({ file, readText });

    expect(fileCheck).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});

describe("drawer-names edition 2", () => {
  it("flags a testing folder from edition 2", () => {
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const file = createRepoPath("src/testing/build-order.ts");
    assert(file.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const fileCheck = prepared.value.createFileCheck({ file: file.value, readText });

    expect(fileCheck).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: "forbidden categorical folder: testing",
          },
        ],
      },
    });
  });

  it("flags a fixtures folder from edition 2", () => {
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const file = createRepoPath("packages/app/fixtures/orders.ts");
    assert(file.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const fileCheck = prepared.value.createFileCheck({ file: file.value, readText });

    expect(fileCheck).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: "forbidden categorical folder: fixtures",
          },
        ],
      },
    });
  });

  it("passes a testing folder in edition 1", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = createRepoPath("src/testing/build-order.ts");
    assert(file.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const fileCheck = prepared.value.createFileCheck({ file: file.value, readText });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });

  it("passes a fixtures folder in edition 1", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = createRepoPath("packages/app/fixtures/orders.ts");
    assert(file.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const fileCheck = prepared.value.createFileCheck({ file: file.value, readText });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });
});
