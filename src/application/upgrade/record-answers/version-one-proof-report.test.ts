import { assert, describe, expect, it, vi } from "vitest";

import type { Finding } from "../../../domain/finding/governance.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import type { SelectionReading } from "../../../domain/settings/selection/selection.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import { versionOneProofReportOf } from "./version-one-proof-report.ts";

const FILE = repoPathOf("lib/legacy.ts");

const SELECTION: SelectionReading = {
  selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
  bindings: [],
  clauseRoots: [],
  excluded: [repoPathOf("generated/item.ts")],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
};

describe("versionOneProofReportOf", () => {
  it("passes the original records to the proof and reports their effect on the unfiltered findings", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const finding: Finding = {
      clause: loops.value,
      mechanism: "walker",
      file: FILE,
      anchor: { line: 4, column: 0 },
      snippet: "while (pending) {}",
    };
    const debt: ExceptionRecord = {
      kind: "file-carve-out",
      clause: loops.value,
      mechanism: "walker",
      file: FILE,
    };
    const findingsFor = vi.fn<EnginePass["findingsFor"]>().mockResolvedValue({
      outcome: "ok",
      value: { findings: [finding], runs: [] },
    });

    const report = await versionOneProofReportOf({
      selection: SELECTION,
      exceptions: { records: [debt], invalid: [] },
      touched: { measured: "yes", paths: new Set() },
      assessment: [],
      unmeasured: [],
      pass: { findingsFor },
    });

    expect(findingsFor).toHaveBeenCalledExactlyOnceWith({ records: [debt] });
    expect(report).toMatchObject({
      outcome: "ok",
      value: { findings: [], exempted: [{ finding }], excluded: ["generated/item.ts"] },
    });
  });

  it("refuses with the version one projection path and its state when measurement cannot run", async () => {
    const findingsFor = vi.fn<EnginePass["findingsFor"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "projection-not-current",
        file: repoPathOf("packages/web/disciplines.eslint.mjs"),
        state: "not-applied",
      },
    });

    const report = await versionOneProofReportOf({
      selection: SELECTION,
      exceptions: { records: [], invalid: [] },
      touched: { measured: "elsewhere" },
      assessment: [],
      unmeasured: [],
      pass: { findingsFor },
    });

    expect(report).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "disciplines.json",
        detail: "packages/web/disciplines.eslint.mjs is not-applied",
      },
    });
  });
});
