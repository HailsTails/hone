import { assert, describe, expect, it, vi } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { mapVisitToCallOfACallSight } from "../../built-unit-called-in-place/call-of-a-call/call-of-a-call.ts";
import { mapVisitToDebuggerSight } from "../../process-global-used-in-place/debugger-statement/debugger-statement.ts";
import { observeWalkerFile } from "../observe-walker-file.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { typeScriptSourceEligibility } from "./source-scope.ts";
import { createSyntaxNodeCheck } from "./syntax-node-check.ts";
import { textsDisk } from "./walker-disk.ts";
import type { WalkerRepository } from "./walker-piece.ts";

const BINDING: CheckBinding = {
  address: "example-symptom#example-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/example-symptom/example-check",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "example-check.ts" },
};

const REPOSITORY = {
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: DEFAULT_TEST_FILES,
} satisfies Omit<WalkerRepository, "files">;

const PIECE = createSyntaxNodeCheck({
  eligibility: typeScriptSourceEligibility,
  found: mapVisitToDebuggerSight,
});

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("createSyntaxNodeCheck", () => {
  it("attaches the visited anchor, the check and the sight's snippet to matching nodes in eligible files", () => {
    const sourceFile = createRepoPath("src/example.ts");
    assert(sourceFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const prepared = PIECE.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [sourceFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: sourceFile.value,
        readText: () => ({ outcome: "ok", value: "const sample = 1;\n  debugger;" }),
      },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/example.ts",
            check: BINDING.address,
            anchor: { line: 2, column: 2 },
            snippet: "debugger",
          },
        ],
        nativeExceptions: [],
        inapplicable: [],
        applicable: [BINDING.address],
      },
    });
  });

  it("flattens and caps a long multi-line snippet the sight gives, at the sight's anchor", () => {
    const sourceFile = createRepoPath("src/example.ts");
    assert(sourceFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const callOfACallPiece = createSyntaxNodeCheck({
      eligibility: typeScriptSourceEligibility,
      found: mapVisitToCallOfACallSight,
    });
    const prepared = callOfACallPiece.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [sourceFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source =
      'const handler = registry\n    .customerReconciliationEntriesWaitingForTheNextScheduledBillingCycle\n    .create({ kind: "review" })(input);';

    const observed = observeWalkerFile({
      file: { file: sourceFile.value, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: BINDING.pieceRoot, bindings: [BINDING], check: prepared.value }],
      parse: loadedParse.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/example.ts",
            check: BINDING.address,
            anchor: { line: 1, column: 16 },
            snippet:
              "registry .customerReconciliationEntriesWaitingForTheNextScheduledBillingCycle .c…",
          },
        ],
        nativeExceptions: [],
        inapplicable: [],
        applicable: [BINDING.address],
      },
    });
  });

  it("skips files outside its scope", () => {
    const declarationFile = createRepoPath("src/example.d.ts");
    assert(declarationFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const prepared = PIECE.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [declarationFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file: declarationFile.value,
      readText: () => ({ outcome: "ok", value: "debugger;" }),
    });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it("leaves a file's reach to the piece's declared scope when given no eligibility", () => {
    const declarationFile = createRepoPath("src/example.d.ts");
    assert(declarationFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const scopedPiece = createSyntaxNodeCheck({ found: mapVisitToDebuggerSight });
    const prepared = scopedPiece.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [declarationFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file: declarationFile.value,
      readText: () => ({ outcome: "ok", value: "debugger;" }),
    });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "syntax", createObservers: expect.any(Function) },
    });
  });

  it("reports a matching node once per check binding", () => {
    const otherBinding: CheckBinding = { ...BINDING, address: "example-symptom#other-check" };
    const sourceFile = createRepoPath("src/example.ts");
    assert(sourceFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const prepared = PIECE.createPreparedCheck({
      bindings: [BINDING, otherBinding],
      repository: { ...REPOSITORY, files: [sourceFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: sourceFile.value, readText: () => ({ outcome: "ok", value: "debugger;" }) },
      pieces: [
        {
          modulePath: BINDING.pieceRoot,
          bindings: [BINDING, otherBinding],
          check: prepared.value,
        },
      ],
      parse: loadedParse.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: "src/example.ts",
            check: BINDING.address,
            anchor: { line: 1, column: 0 },
            snippet: "debugger",
          },
          {
            file: "src/example.ts",
            check: otherBinding.address,
            anchor: { line: 1, column: 0 },
            snippet: "debugger",
          },
        ],
        nativeExceptions: [],
        inapplicable: [],
        applicable: [BINDING.address, otherBinding.address],
      },
    });
  });

  it("skips an eligible file when no check binds to the piece", () => {
    const sourceFile = createRepoPath("src/example.ts");
    assert(sourceFile.outcome === "ok");
    assert(loadedParse.outcome === "ok");
    const prepared = PIECE.createPreparedCheck({
      bindings: [],
      repository: { ...REPOSITORY, files: [sourceFile.value] },
      syntaxApi: loadedParse.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file: sourceFile.value,
      readText: () => ({ outcome: "ok", value: "debugger;" }),
    });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});
