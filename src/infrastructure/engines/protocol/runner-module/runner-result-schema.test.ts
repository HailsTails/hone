import { describe, expect, it } from "vitest";

import { PROJECTION_WRITE_EFFECTS } from "../../../../domain/runner/runner-result-types.ts";
import {
  caseVerdictSchema,
  hitSchema,
  projectionWriteSchema,
  runnerResultSchema,
} from "./runner-result-schema.ts";

const hit = {
  clause: { ruleSet: "hone", discipline: "CD-14", clause: "no-class-syntax" },
  file: "src/a.ts",
  anchor: { line: 3, column: 5 },
  snippet: "class A {}",
};

describe("hitSchema", () => {
  it("accepts a hit naming a clause address, a repository file, an anchor and a snippet", () => {
    const parsed = hitSchema.safeParse(hit);

    expect(parsed).toEqual({ success: true, data: hit });
  });

  it("accepts a hit on a named rule set's clause", () => {
    const named = {
      clause: { ruleSet: { name: "probe" }, discipline: "PD-1", clause: "no-tmp-files" },
      file: "src/a.ts",
      anchor: { line: 1, column: 1 },
      snippet: "tmp",
    };

    const parsed = hitSchema.safeParse(named);

    expect(parsed).toEqual({ success: true, data: named });
  });

  it("cuts a snippet longer than the snippet limit, so one long line cannot flood the report", () => {
    const overlong = {
      ...hit,
      snippet:
        "class A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dtail",
    };

    const parsed = hitSchema.parse(overlong);

    expect(parsed).toEqual({
      ...hit,
      snippet:
        "class A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class Dclass A {} class B {} class C {} class D…",
    });
  });

  it("refuses a hit whose file is not a repository path", () => {
    const parsed = hitSchema.safeParse({ ...hit, file: "/repo/src/a.ts" });

    expect(parsed.success).toBe(false);
  });

  it("accepts a hit anchored at line 1, column 0", () => {
    const anchored = { ...hit, anchor: { line: 1, column: 0 } };

    const parsed = hitSchema.safeParse(anchored);

    expect(parsed).toEqual({ success: true, data: anchored });
  });

  it("refuses a hit anchored at line 0", () => {
    const parsed = hitSchema.safeParse({ ...hit, anchor: { line: 0, column: 5 } });

    expect(parsed.success).toBe(false);
  });

  it("accepts a hit whose piece names a fix and the form that shows it", () => {
    const remedied = {
      ...hit,
      remedy: { fix: "write a factory", form: "a-class-and-its-factory" },
    };

    const parsed = hitSchema.safeParse(remedied);

    expect(parsed).toEqual({ success: true, data: remedied });
  });

  it("keeps no page a remedy names, leaving the page to the check", () => {
    const paged = {
      ...hit,
      remedy: { fix: "write a factory", page: "CHECKS.md", form: "a-class-and-its-factory" },
    };

    const parsed = hitSchema.safeParse(paged);

    expect(parsed).toEqual({
      success: true,
      data: { ...hit, remedy: { fix: "write a factory", form: "a-class-and-its-factory" } },
    });
  });

  it.each([
    { name: "a package subpath", specifics: { "outside-party": "lodash/fp" } },
    { name: "a scheme module", specifics: { "outside-party": "node:fs" } },
    { name: "a scoped package subpath", specifics: { "outside-party": "@scope/pkg/sub" } },
    { name: "a target type", specifics: { "target-type": "ReadonlyArray<RowShape>" } },
  ])(
    "keeps each specific the hit reports, $name, exactly as the check wrote it",
    ({ specifics }) => {
      const reported = { ...hit, specifics };

      const parsed = hitSchema.safeParse(reported);

      expect(parsed).toEqual({ success: true, data: reported });
    },
  );

  it.each([
    { name: "an empty outside party", specifics: { "outside-party": "" } },
    { name: "a specific no check reports", specifics: { "flagged-name": "Thing" } },
  ])("refuses $name", ({ specifics }) => {
    const parsed = hitSchema.safeParse({ ...hit, specifics });

    expect(parsed.success).toBe(false);
  });

  it.each([
    { name: "an empty fix", remedy: { fix: "", form: "a-class" } },
    { name: "a form with a space", remedy: { fix: "write a factory", form: "a class" } },
    { name: "a form with a capital", remedy: { fix: "write a factory", form: "A-class" } },
    { name: "a form with a leading hash", remedy: { fix: "write a factory", form: "#a-class" } },
    { name: "no form", remedy: { fix: "write a factory" } },
  ])("refuses a remedy with $name", ({ remedy }) => {
    const parsed = hitSchema.safeParse({ ...hit, remedy });

    expect(parsed.success).toBe(false);
  });
});

describe("caseVerdictSchema", () => {
  it("accepts a case name with its flagged lines", () => {
    const verdict = { caseName: "class", flaggedLines: [1, 4] };

    const parsed = caseVerdictSchema.safeParse(verdict);

    expect(parsed).toEqual({ success: true, data: verdict });
  });

  it("refuses flagged lines that are not numbers", () => {
    const parsed = caseVerdictSchema.safeParse({ caseName: "class", flaggedLines: ["1"] });

    expect(parsed.success).toBe(false);
  });

  it("refuses a verdict with no case name", () => {
    const parsed = caseVerdictSchema.safeParse({ flaggedLines: [] });

    expect(parsed.success).toBe(false);
  });
});

describe("projectionWriteSchema", () => {
  it.each(PROJECTION_WRITE_EFFECTS)("accepts a %s write", (effect) => {
    const projectionWrite = { path: "eslint.config.js", effect };

    const parsed = projectionWriteSchema.safeParse(projectionWrite);

    expect(parsed).toEqual({ success: true, data: projectionWrite });
  });

  it("refuses an effect outside the projection write effects", () => {
    const parsed = projectionWriteSchema.safeParse({ path: "eslint.config.js", effect: "deleted" });

    expect(parsed.success).toBe(false);
  });

  it("refuses a write whose path is not a repository path", () => {
    const parsed = projectionWriteSchema.safeParse({
      path: "../eslint.config.js",
      effect: "written",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("runnerResultSchema", () => {
  it("parses an ok envelope carrying its value", () => {
    const envelope = {
      outcome: "ok",
      value: { path: "eslint.config.js", effect: "written" },
    };

    const parsed = runnerResultSchema({ value: projectionWriteSchema }).safeParse(envelope);

    expect(parsed).toEqual({ success: true, data: envelope });
  });

  it("parses a failed envelope carrying a runner failure", () => {
    const envelope = {
      outcome: "failed",
      error: { kind: "tool-failed", detail: "eslint exited 2" },
    };

    const parsed = runnerResultSchema({ value: projectionWriteSchema }).safeParse(envelope);

    expect(parsed).toEqual({ success: true, data: envelope });
  });

  it("refuses an ok envelope whose value fails the value schema", () => {
    const parsed = runnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "ok",
      value: "no write",
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a failed envelope whose error is not a runner failure", () => {
    const parsed = runnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "failed",
      error: { kind: "disk-full" },
    });

    expect(parsed.success).toBe(false);
  });
});
