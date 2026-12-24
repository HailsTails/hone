import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { VersionOneCommandRequest } from "../../src/application/ports/version-one-command-request.ts";
import type { VersionTwoCheckRun } from "../../src/composition/check-command.ts";
import { INSTALLED_PORTS } from "../../src/composition/run-tool-command.ts";
import type {
  AttributedCheckException,
  CheckFinding,
} from "../../src/domain/finding/governance.ts";
import {
  createCheckEngines,
  createRuleContent,
  type HeldCheck,
} from "../../src/domain/language-layer/rule-content.ts";
import type {
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../src/domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../src/domain/records/answering/finding-counts.ts";
import type { RunReport } from "../../src/domain/report/run-report.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
import type { VersionTwoReportOutput } from "../../src/domain/settings/report-output.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { runSelfCheck, versionTwoSelfCheckOutcomeOf } from "./self-check-gate.ts";

const EMPTY_RUN_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  "not-adopted": [],
  "not-run": [],
  editions: [],
  forfeitures: [],
  findings: [],
  answered: [],
  held: [],
  available: [],
  stale: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  refused: [],
  unmeasured: [],
  "projection-problems": [],
  assessment: [],
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
};

const NAMED_CLASS = {
  ruleSet: TOOL_RULE_SET,
  check: "class-declared#class-syntax",
  anchor: { line: 3, column: 0 },
  snippet: "class A {}",
  mechanism: "walker",
} satisfies Omit<CheckFinding, "file">;

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const EMPTY_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const SELF_CHECK_PORTS = {
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/package.json", detail: "absent" },
    }),
    write: vi.fn<FileTextPort["write"]>(),
  },
};

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const createCheckRun = (request: {
  readonly report: RunReport;
  readonly output: VersionTwoReportOutput;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): VersionTwoCheckRun => ({
  located: {
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
  },
  commands: {
    projectCommand: "corepack pnpm run project",
    pruneCommand: "corepack pnpm run prune-debt",
  },
  run: {
    report: request.report,
    content: createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
    }),
    engines: createCheckEngines<HeldCheck>({ catalogues: [] }),
    touched: { measured: "yes", paths: new Set() },
    output: request.output,
    runs: [],
    moved: [],
    records: [],
    changed: new Set(),
    request: { kind: "none" },
    base: { measured: "no", base: { state: "not-given" } },
  },
});

describe("versionTwoSelfCheckOutcomeOf", () => {
  it("passes a clean run, printing the gate line as its only verdict", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const outcome = versionTwoSelfCheckOutcomeOf({
      ports: SELF_CHECK_PORTS,
      produced: createCheckRun({
        report: EMPTY_RUN_REPORT,
        output: "full",
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
    });

    expect(outcome).toEqual({
      code: 0,
      text: "self-check: pass, no failing section holds an entry\n",
    });
  });

  it("fails a run holding findings and unrecorded native exceptions, naming both after the report's sections", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const ignored = {
      ruleSet: "hone",
      kind: "ignore",
      check: "class-declared#class-syntax",
      mechanism: "eslint",
    } satisfies Omit<AttributedCheckException, "file">;

    const outcome = versionTwoSelfCheckOutcomeOf({
      ports: SELF_CHECK_PORTS,
      produced: createCheckRun({
        report: {
          ...EMPTY_RUN_REPORT,
          findings: [{ ...NAMED_CLASS, file: file.value }],
          unrecorded: [
            { ...ignored, file: file.value },
            { ...ignored, file: file.value },
          ],
        },
        output: "counts",
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
    });

    expect(outcome).toEqual({
      code: 1,
      text: "findings (1)\nunrecorded (2)\nself-check: fail, failing sections hold entries: findings (1), unrecorded (2)\n",
    });
  });

  it("marks the gate line as a partial assessment when part of the assessment was left to another run, though the output hides the assessment section", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const outcome = versionTwoSelfCheckOutcomeOf({
      ports: SELF_CHECK_PORTS,
      produced: createCheckRun({
        report: {
          ...EMPTY_RUN_REPORT,
          assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
        },
        output: "actionable",
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
    });

    expect(outcome).toEqual({
      code: 0,
      text: "self-check: pass (partial assessment), no failing section holds an entry\n",
    });
  });

  it("fails naming each failing section that holds an entry, in the order the report lists them", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const record = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(record.outcome === "ok");

    const outcome = versionTwoSelfCheckOutcomeOf({
      ports: SELF_CHECK_PORTS,
      produced: createCheckRun({
        report: {
          ...EMPTY_RUN_REPORT,
          findings: [{ ...NAMED_CLASS, file: source.value }],
          misnamed: [
            {
              kind: "names-no-check",
              ruleId: "hone/no-such-check",
              file: source.value,
              line: 3,
              text: "// eslint-disable-line hone/no-such-check",
            },
          ],
          refused: [
            {
              place: { file: record.value, index: 1 },
              refusals: [{ kind: "carried-changed-since-base" }],
            },
          ],
          unmeasured: [{ kind: "import-unmeasured", base: { state: "not-given" } }],
        },
        output: "counts",
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
    });

    expect(outcome).toEqual({
      code: 1,
      text: "findings (1)\nmisnamed (1)\nrefused (1)\nunmeasured (1)\nself-check: fail, failing sections hold entries: findings (1), misnamed (1), refused (1), unmeasured (1)\n",
    });
  });

  it("marks a failing gate line as a partial assessment too", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const outcome = versionTwoSelfCheckOutcomeOf({
      ports: SELF_CHECK_PORTS,
      produced: createCheckRun({
        report: {
          ...EMPTY_RUN_REPORT,
          unmeasured: [{ kind: "import-unmeasured", base: { state: "not-given" } }],
          assessment: [{ concern: "carried-standing", assessedBy: "elsewhere", carried: 1 }],
        },
        output: "verdict-only",
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
    });

    expect(outcome).toEqual({
      code: 1,
      text: "self-check: fail (partial assessment), failing sections hold entries: unmeasured (1)\n",
    });
  });
});

const processWith = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

describe("runSelfCheck", () => {
  it("prints the checkout upgrade remedy when check finds a version 1 repository", async () => {
    assert(INSTALLED_PORTS.outcome === "ok");
    const exists = vi
      .spyOn(INSTALLED_PORTS.value.fileText, "exists")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const processPort = processWith({ arguments: ["check", "--repo", "."] });

    await runSelfCheck({ process: processPort, moduleUrl: "file:///install/src/hone.ts" });
    exists.mockRestore();

    expect(processPort.writeOut).toHaveBeenCalledExactlyOnceWith({
      text: expect.stringContaining("node src/hone.ts upgrade --repo .,"),
    });
    expect(processPort.exitWith).toHaveBeenCalledExactlyOnceWith({ code: 2 });
  });

  it("takes the hone subcommands, so a missing one exits 2 with the arguments-invalid line and reads nothing", async () => {
    const processPort = processWith({ arguments: ["--repo", "."] });
    const read = vi.fn<FileTextPort["read"]>();
    const request: VersionOneCommandRequest = {
      process: processPort,
      path: {
        join: vi.fn(),
        relative: vi.fn(),
        joinRepository: vi.fn(),
        directoryOf: vi.fn(),
        repositoryDirectoryOf: vi.fn(),
        resolve: vi.fn(),
        fromFileUrl: vi.fn(),
      },
      fileText: { read, exists: vi.fn(), write: vi.fn() },
      modules: { load: vi.fn() },
      git: {
        trackedPaths: vi.fn(),
        entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
        changedSince: vi.fn(),
        textInBase: vi.fn(),
        renamedSince: vi.fn(),
      },
      exceptionRepositoryOf: vi.fn(),
      exceptionEntryParser: {
        parseExceptionEntries: vi.fn(),
        importedEntriesIn: vi.fn(),
        importSourcesOf: vi.fn(),
      },
      selectionRepositoryOf: vi.fn(),
      shownPathOfRepository: vi.fn(),
      moduleUrl: "file:///install/src/hone.ts",
    };

    await runSelfCheck(request);

    const writes = vi.mocked(processPort.writeOut).mock.calls;
    const exits = vi.mocked(processPort.exitWith).mock.calls;

    expect({ writes, exits, reads: read.mock.calls }).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: arguments-invalid hone has no command "--repo"; /,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      reads: [],
    });
  });
});

it("names the comparison section when it is the only refusal", () => {
  const repoRoot = createAbsoluteRoot(REPO_ROOT);
  assert(repoRoot.outcome === "ok");
  const installRoot = createAbsoluteRoot(INSTALL_ROOT);
  assert(installRoot.outcome === "ok");
  const report: RunReport = {
    ...EMPTY_RUN_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: { revision: "pinned", issues: [{ kind: "base-refused" }] },
  };
  const produced = createCheckRun({
    report,
    output: "actionable",
    repoRoot: repoRoot.value,
    installRoot: installRoot.value,
  });

  const checked = versionTwoSelfCheckOutcomeOf({ ports: SELF_CHECK_PORTS, produced });

  expect(checked.code).toBe(1);
  expect(checked.text).toContain("debt comparison (1) against pinned");
  expect(checked.text).toContain(
    "self-check: fail, failing sections hold entries: debt comparison (1)",
  );
});
