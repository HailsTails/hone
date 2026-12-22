import { assert, describe, expect, it, vi } from "vitest";

import type { ProofRunSources } from "../../application/ports/upgrade/proof-runs.ts";
import {
  createCheckEngines,
  createRuleContent,
  type HeldCheck,
} from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { CheckReport } from "../../domain/report/check-report.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createProofRuns } from "./proof-runs.ts";

const AFTER: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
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

const WRITTEN_FILE = "hone.eslint.d.mts";

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  namedBans: [],
  checks: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});
const ENGINES = createCheckEngines<HeldCheck>({ catalogues: [] });

const POINTERS = {
  showPage: ({ target }: { readonly target: string }) => target,
  pruneCommand: "hone prune-debt --repo .",
  projectCommand: "hone project --repo .",
};

describe("createProofRuns", () => {
  it("hands back the version 1 report", async () => {
    const BEFORE: CheckReport = {
      excluded: [],
      notAdopted: [],
      notRun: [],
      editions: [],
      findings: [],
      exempted: [],
      uncovered: [],
      stale: [],
      forfeited: [],
      unrecorded: [],
      doublyHeld: [],
      invalidRecords: [],
      unmeasured: [],
      projectionProblems: [],
      assessment: [],
    };

    const runs = createProofRuns({
      versionOne: vi
        .fn<ProofRunSources["versionOne"]>()
        .mockResolvedValue({ outcome: "ok", value: BEFORE }),
      versionTwo: vi.fn<ProofRunSources["versionTwo"]>(),
      pointers: POINTERS,
    });

    const before = await runs.versionOne();

    expect(before).toEqual({ outcome: "ok", value: BEFORE });
  });

  it("carries a version 1 failure as it was", async () => {
    const failure: LoadFailure = { kind: "selection-absent", repo: "/repo" };
    const runs = createProofRuns({
      versionOne: vi
        .fn<ProofRunSources["versionOne"]>()
        .mockResolvedValue({ outcome: "failed", error: { kind: "load-failed", failure } }),
      versionTwo: vi.fn<ProofRunSources["versionTwo"]>(),
      pointers: POINTERS,
    });

    const before = await runs.versionOne();

    expect(before).toEqual({
      outcome: "failed",
      error: { kind: "load-failed", failure },
    });
  });

  it("hands back the version 2 run's report with no failing lines when it passes, handing the run the files the upgrade wrote", async () => {
    const file = createRepoPath(WRITTEN_FILE);
    assert(file.outcome === "ok");
    const written = { written: [file.value] };
    const versionTwo = vi.fn<ProofRunSources["versionTwo"]>().mockResolvedValue({
      outcome: "ok",
      value: { report: AFTER, content: CONTENT, engines: ENGINES },
    });
    const runs = createProofRuns({
      versionOne: vi.fn<ProofRunSources["versionOne"]>(),
      versionTwo,
      pointers: POINTERS,
    });

    const checked = await runs.versionTwo(written);

    expect({ checked, calls: versionTwo.mock.calls }).toEqual({
      checked: { outcome: "ok", value: { report: AFTER, failing: [] } },
      calls: [[written]],
    });
  });

  it("gives the failing sections' lines of a run that fails", async () => {
    const file = createRepoPath(WRITTEN_FILE);
    assert(file.outcome === "ok");
    const written = { written: [file.value] };
    const failingReport: RunReport = {
      ...AFTER,
      unmeasured: [
        { kind: "engine-not-run", engine: { name: "eslint" }, projection: "measured-nothing" },
      ],
    };
    const versionTwo = vi.fn<ProofRunSources["versionTwo"]>().mockResolvedValue({
      outcome: "ok",
      value: { report: failingReport, content: CONTENT, engines: ENGINES },
    });
    const runs = createProofRuns({
      versionOne: vi.fn<ProofRunSources["versionOne"]>(),
      versionTwo,
      pointers: POINTERS,
    });

    const checked = await runs.versionTwo(written);

    expect(checked).toEqual({
      outcome: "ok",
      value: {
        report: failingReport,
        failing: [
          "unmeasured (1)",
          "engine-not-run eslint measured-nothing: the eslint engine measured no file in this run, so the records its checks answer were not judged, neither kept as answering nor removed as stale; check that the eslint configuration lints the files under check",
        ],
      },
    });
  });

  it("carries a version 2 load failure as it was", async () => {
    const file = createRepoPath(WRITTEN_FILE);
    assert(file.outcome === "ok");
    const written = { written: [file.value] };
    const failure: RunLoadFailure = {
      context: "shared",
      failure: { kind: "config-absent", repo: "/repo" },
    };
    const runs = createProofRuns({
      versionOne: vi.fn<ProofRunSources["versionOne"]>(),
      versionTwo: vi
        .fn<ProofRunSources["versionTwo"]>()
        .mockResolvedValue({ outcome: "failed", error: failure }),
      pointers: POINTERS,
    });

    const checked = await runs.versionTwo(written);

    expect(checked).toEqual({
      outcome: "failed",
      error: { kind: "run-load-failed", failure },
    });
  });
});
