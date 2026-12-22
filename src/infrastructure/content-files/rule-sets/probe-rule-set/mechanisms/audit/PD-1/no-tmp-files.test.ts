import { assert, describe, expect, it, vi } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../../../domain/repository/changed-files.ts";
import { createEdition } from "../../../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../../../domain/runner/check-binding.ts";
import { textsDisk } from "../../../../../../engines/walker/runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../../../../engines/walker/runner/toolchain/typescript-toolchain.ts";
import { repoPathSchema } from "../../../../../../hone-records-folder/repo-path.ts";
import { check } from "./no-tmp-files.ts";

const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../../../..`,
    installForm: "source",
  }),
});

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const ADDRESS = "temporary-file#no-tmp-files";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/probe/mechanisms/audit/PD-1",
  settingValues: {},
  settings: { module: "no-tmp-files.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("probe PD-1 no-tmp-files path check", () => {
  it("loads the typescript line from the development install", () => {
    assert(
      loadedParsePort.outcome === "ok",
      "the typescript line loads from the development install",
    );

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("flags a file whose name ends .tmp.ts at line 1", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const file = repoPathSchema.parse("src/scratch.tmp.ts");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [clause],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });

    expect(fileCheck).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "src/scratch.tmp.ts" }],
      },
    });
  });

  it("passes an ordinary TypeScript file", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const file = repoPathSchema.parse("src/kept.ts");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [clause],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });

    expect(fileCheck).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
  });
});
