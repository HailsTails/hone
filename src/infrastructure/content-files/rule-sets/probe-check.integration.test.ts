import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../application/ports/engine/engine-run.ts";
import type { EntryKindPort } from "../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ClauseBinding } from "../../../domain/settings/selection/selection.ts";
import { selectionFrom } from "../../disciplines-file/consumer-selection.ts";
import { selectionFileOf } from "../../disciplines-file/selection-file.ts";
import { createWalkerRunner } from "../../engines/walker/runner/create-walker-runner.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../engines/walker/runner/toolchain/typescript-toolchain.ts";
import * as exportTestSibling from "../../engines/walker/unit-without-a-running-test/companion-test-file/export-test-sibling.ts";
import { createDefaultFileTextPort } from "../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../node/path-port.ts";
import * as noTmpFiles from "./probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts";
import { createRuleSetFiles } from "./rule-set-files.ts";

const ABSENT_ENTRY_KIND: EntryKindPort = { kindOf: () => "absent" };

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../..`,
    installForm: "source",
  }),
});

const TEMPORARY_SOURCE = "const scratch = 1;\n";
const UNSIBLINGED_SOURCE = "export const kept = 1;\n";
const PLAIN_SOURCE = "export const plain = 3;\n";
const PLAIN_TEST_SOURCE = 'import { plain } from "./plain.ts";\n';

const path = createDefaultPathPort({});

const resolvedInstallRoot = path.resolve({
  path: path.join({ segments: [import.meta.dirname, "..", "..", "..", ".."] }),
});

const resolvedRuleSetsRoot = path.resolve({ path: import.meta.dirname });

const REPO_ROOT = "/repo";

const SOURCES: Readonly<Record<string, string>> = {
  [path.join({ segments: [REPO_ROOT, "src/scratch.tmp.ts"] })]: TEMPORARY_SOURCE,
  [path.join({ segments: [REPO_ROOT, "src/kept.ts"] })]: UNSIBLINGED_SOURCE,
  [path.join({ segments: [REPO_ROOT, "src/plain.ts"] })]: PLAIN_SOURCE,
  [path.join({ segments: [REPO_ROOT, "src/plain.test.ts"] })]: PLAIN_TEST_SOURCE,
};

const fileText: FileTextPort = {
  read: ({ path: file }) => {
    const source = SOURCES[file];
    return source === undefined
      ? {
          outcome: "failed",
          error: { kind: "unreadable", path: file, detail: "No source supplied" },
        }
      : { outcome: "ok", value: source };
  },
  exists: () => "present",
  write: vi.fn<FileTextPort["write"]>(),
};

const SELECTION_FILE_PATH = path.join({ segments: [import.meta.dirname, "disciplines.json"] });

const selectionFile = selectionFileOf({
  path: SELECTION_FILE_PATH,
  document: {
    version: 1,
    ruleSets: { probe: "probe-rule-set" },
    clauses: { "probe/PD-1#no-tmp-files": "walker", "CD-23#export-test-sibling": "walker" },
  },
});

const PROBE_ADDRESS = "temporary-file#no-tmp-files";
const EXPORT_TEST_SIBLING_ADDRESS = "unit-without-a-running-test#companion-test-file";

const TRACKED = [
  "src/scratch.tmp.ts",
  "src/kept.ts",
  "src/plain.ts",
  "src/plain.test.ts",
  "README.md",
] as const;

const createPieceModules = (request: {
  readonly installRoot: AbsolutePath;
  readonly ruleSetsRoot: AbsolutePath;
}): ModuleLoaderPort => {
  const modules: Readonly<Record<string, unknown>> = {
    [path.join({
      segments: [
        request.installRoot,
        "src",
        "infrastructure",
        "engines",
        "walker",
        "unit-without-a-running-test",
        "companion-test-file",
        "export-test-sibling.ts",
      ],
    })]: exportTestSibling,
    [path.join({
      segments: [
        request.ruleSetsRoot,
        "probe-rule-set",
        "mechanisms",
        "audit",
        "PD-1",
        "no-tmp-files.ts",
      ],
    })]: noTmpFiles,
  };
  return {
    load: ({ path: modulePath }) => Promise.resolve({ outcome: "ok", value: modules[modulePath] }),
  };
};

const createRunRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly probeBinding: ClauseBinding;
  readonly exportTestSiblingBinding: ClauseBinding;
  readonly tracked: readonly RepoPath[];
}): NamedEngineRunRequest => ({
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  files: request.tracked,
  trackedPaths: request.tracked,
  uncheckedPaths: [],
  bindings: [
    {
      address: PROBE_ADDRESS,
      ruleSet: "hone",
      engine: "walker",
      checkSettings: request.probeBinding.clause.clauseSettings,
      pieceRoot: request.probeBinding.clause.pieceRoot,
      anchor: request.probeBinding.clause.anchor,
      edition: request.probeBinding.clause.edition,
      settings: request.probeBinding.clause.settings,
    },
    {
      address: EXPORT_TEST_SIBLING_ADDRESS,
      ruleSet: "hone",
      engine: "walker",
      checkSettings: request.exportTestSiblingBinding.clause.clauseSettings,
      pieceRoot: request.exportTestSiblingBinding.clause.pieceRoot,
      anchor: request.exportTestSiblingBinding.clause.anchor,
      edition: request.exportTestSiblingBinding.clause.edition,
      settings: request.exportTestSiblingBinding.clause.settings,
    },
  ],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
});

describe("a run selecting the probe rule set's PD-1 beside CD-23 through the audit", () => {
  it("loads the TypeScript 6 line from the development install", () => {
    assert(parsed.outcome === "ok");

    expect(parsed.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("flags the temporary file through the probe and the unit without a test sibling through CD-23 in one run", async () => {
    assert(parsed.outcome === "ok");
    assert(resolvedInstallRoot.outcome === "ok");
    assert(resolvedRuleSetsRoot.outcome === "ok");
    assert(selectionFile.outcome === "ok");
    const tracked = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(tracked.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const selection = selectionFrom({
      ruleSetFiles: createRuleSetFiles({ fileText: createDefaultFileTextPort({}), path }),
      path,
      repoRoot: resolvedRuleSetsRoot.value,
      installRoot: resolvedInstallRoot.value,
      moduleExtension: ".ts",
      file: selectionFile.value,
      filePath: SELECTION_FILE_PATH,
    });
    assert(selection.outcome === "ok");
    const [probeBinding, exportTestSiblingBinding] = selection.value.bindings;
    assert.isDefined(probeBinding);
    assert.isDefined(exportTestSiblingBinding);
    const runner = createWalkerRunner({
      fileText,
      modules: createPieceModules({
        installRoot: resolvedInstallRoot.value,
        ruleSetsRoot: resolvedRuleSetsRoot.value,
      }),
      path,
      parse: parsed.value,
      entryKind: ABSENT_ENTRY_KIND,
    });

    const ran = await runner.run(
      createRunRequest({
        repoRoot: repoRoot.value,
        installRoot: resolvedInstallRoot.value,
        probeBinding,
        exportTestSiblingBinding,
        tracked: tracked.value,
      }),
    );

    assert(ran.outcome === "ok");

    expect(ran.value.hits).toEqual([
      {
        check: PROBE_ADDRESS,
        file: "src/scratch.tmp.ts",
        anchor: { line: 1, column: 0 },
        snippet: "src/scratch.tmp.ts",
      },
      {
        check: EXPORT_TEST_SIBLING_ADDRESS,
        file: "src/kept.ts",
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("parses each tracked TypeScript file exactly once", async () => {
    assert(parsed.outcome === "ok");
    assert(resolvedInstallRoot.outcome === "ok");
    assert(resolvedRuleSetsRoot.outcome === "ok");
    assert(selectionFile.outcome === "ok");
    const tracked = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(tracked.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const selection = selectionFrom({
      ruleSetFiles: createRuleSetFiles({ fileText: createDefaultFileTextPort({}), path }),
      path,
      repoRoot: resolvedRuleSetsRoot.value,
      installRoot: resolvedInstallRoot.value,
      moduleExtension: ".ts",
      file: selectionFile.value,
      filePath: SELECTION_FILE_PATH,
    });
    assert(selection.outcome === "ok");
    const [probeBinding, exportTestSiblingBinding] = selection.value.bindings;
    assert.isDefined(probeBinding);
    assert.isDefined(exportTestSiblingBinding);
    const parse = { ...parsed.value };
    const parseCalls = vi.spyOn(parse, "parse");
    const runner = createWalkerRunner({
      fileText,
      modules: createPieceModules({
        installRoot: resolvedInstallRoot.value,
        ruleSetsRoot: resolvedRuleSetsRoot.value,
      }),
      path,
      parse,
      entryKind: ABSENT_ENTRY_KIND,
    });

    await runner.run(
      createRunRequest({
        repoRoot: repoRoot.value,
        installRoot: resolvedInstallRoot.value,
        probeBinding,
        exportTestSiblingBinding,
        tracked: tracked.value,
      }),
    );

    expect(parseCalls.mock.calls).toEqual([
      [{ fileName: "src/scratch.tmp.ts", source: TEMPORARY_SOURCE }],
      [{ fileName: "src/kept.ts", source: UNSIBLINGED_SOURCE }],
      [{ fileName: "src/plain.ts", source: PLAIN_SOURCE }],
    ]);
  });
});
