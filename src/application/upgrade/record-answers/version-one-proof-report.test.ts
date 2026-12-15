import { assert, describe, expect, it, vi } from "vitest";

import type { Finding } from "../../../domain/finding/governance.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { SelectionReading } from "../../../domain/settings/selection/selection.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import { versionOneProofReportOf } from "./version-one-proof-report.ts";

const SELECTION = {
  selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
  bindings: [],
  clauseRoots: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
} satisfies Omit<SelectionReading, "excluded">;

describe("versionOneProofReportOf", () => {
  it("passes the original records to the proof and reports their effect on the unfiltered findings", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const paths = everyOk({
      entries: ["lib/legacy.ts", "generated/item.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, excluded] = paths.value;
    const finding: Finding = {
      clause: loops.value,
      mechanism: "walker",
      file,
      anchor: { line: 4, column: 0 },
      snippet: "while (pending) {}",
    };
    const debt: ExceptionRecord = {
      kind: "file-carve-out",
      clause: loops.value,
      mechanism: "walker",
      file,
    };
    const findingsFor = vi.fn<EnginePass["findingsFor"]>().mockResolvedValue({
      outcome: "ok",
      value: { findings: [finding], runs: [] },
    });

    const report = await versionOneProofReportOf({
      selection: { ...SELECTION, excluded: [excluded] },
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
    const paths = everyOk({
      entries: ["packages/web/disciplines.eslint.mjs", "generated/item.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, excluded] = paths.value;
    const findingsFor = vi.fn<EnginePass["findingsFor"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "projection-not-current",
        file: projection,
        state: "not-applied",
      },
    });

    const report = await versionOneProofReportOf({
      selection: { ...SELECTION, excluded: [excluded] },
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
