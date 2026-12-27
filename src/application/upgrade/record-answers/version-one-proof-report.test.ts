import { assert, describe, expect, it, vi } from "vitest";

import type { Finding } from "../../../domain/finding/governance.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { SelectionReading } from "../../../domain/settings/selection/selection.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import { createVersionOneProofReport } from "./version-one-proof-report.ts";

const SELECTION = {
  selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
  bindings: [],
  clauseRoots: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
} satisfies Omit<SelectionReading, "excluded">;

describe("createVersionOneProofReport", () => {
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

    const report = await createVersionOneProofReport({
      selection: { ...SELECTION, excluded: [excluded] },
      exceptions: { records: [debt], invalid: [] },
      touched: { measured: "yes", paths: new Set() },
      assessment: [],
      unmeasured: [],
      pass: { findingsFor },
    });

    expect(findingsFor).toHaveBeenCalledExactlyOnceWith({ records: [debt] });
    expect(report).toEqual({
      outcome: "ok",
      value: {
        assessment: [],
        doublyHeld: [],
        editions: [],
        excluded: ["generated/item.ts"],
        exempted: [{ finding, by: [debt] }],
        findings: [],
        forfeited: [],
        invalidRecords: [],
        notAdopted: [],
        notRun: [],
        projectionProblems: [],
        stale: [],
        uncovered: [],
        unmeasured: [],
        unrecorded: [],
      },
    });
  });

  it.each([
    {
      failure: {
        kind: "version-one-unloaded",
        failure: {
          kind: "runner-failed",
          mechanism: "eslint",
          failures: [
            { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
            {
              kind: "plugin-conflict",
              detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
            },
          ],
        },
      },
    },
    {
      failure: {
        kind: "version-one-names-refused",
        refusals: [
          { kind: "check-on-several-clauses", check: "loop-keyword#loops", mechanism: "walker" },
          { kind: "check-on-several-clauses", check: "rebinding#loops", mechanism: "eslint" },
        ],
      },
    },
  ] as const)(
    "refuses with the $failure.kind that stopped version 1's run, as it is",
    async ({ failure }) => {
      const findingsFor = vi.fn<EnginePass["findingsFor"]>().mockResolvedValue({
        outcome: "failed",
        error: failure,
      });

      const report = await createVersionOneProofReport({
        selection: { ...SELECTION, excluded: [] },
        exceptions: { records: [], invalid: [] },
        touched: { measured: "elsewhere" },
        assessment: [],
        unmeasured: [],
        pass: { findingsFor },
      });

      expect(report).toEqual({ outcome: "failed", error: { kind: "pass-failed", failure } });
    },
  );
});
