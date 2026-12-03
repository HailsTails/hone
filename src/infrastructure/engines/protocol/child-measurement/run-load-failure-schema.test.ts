import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { runLoadFailureSchema } from "./run-load-failure-schema.ts";

describe("runLoadFailureSchema", () => {
  it("reads a load failure back with its kind", () => {
    const parsed = runLoadFailureSchema.safeParse({ kind: "config-absent", repo: "/repo" });

    expect(parsed).toEqual({ success: true, data: { kind: "config-absent", repo: "/repo" } });
  });

  it("reads back a refused no-new-findings run that lacks a landing commit", () => {
    const parsed = runLoadFailureSchema.safeParse({ kind: "landing-revision-required" });

    expect(parsed).toEqual({ success: true, data: { kind: "landing-revision-required" } });
  });

  it("reads a stale projection back with the project command and the file", () => {
    const parsed = runLoadFailureSchema.safeParse({
      kind: "projection-stale",
      problem: {
        scope: "projection",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: repoPathOf("hone.eslint.ts"),
      },
      projectCommand: "hone project --repo /repo",
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        kind: "projection-stale",
        problem: {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: repoPathOf("hone.eslint.ts"),
        },
        projectCommand: "hone project --repo /repo",
      },
    });
  });

  it("reads a stale projection failure for an obsolete output", () => {
    const failure = {
      kind: "projection-stale",
      problem: {
        scope: "file",
        engine: { name: "eslint" },
        state: "left-over",
        file: "hone.eslint.ts",
      },
      projectCommand: "hone project --repo /repo",
    };

    expect(runLoadFailureSchema.safeParse(failure)).toEqual({ success: true, data: failure });
  });

  it("reads an out-of-date package projection with its recovery command", () => {
    const failure = {
      kind: "projection-stale",
      problem: {
        scope: "slice",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: "packages/web/hone.eslint.ts",
      },
      projectCommand: "hone project --repo /repo",
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an engine's failure back with the runner failure it carries", () => {
    const parsed = runLoadFailureSchema.safeParse({
      kind: "engine-failed",
      engine: { named: "engine", engine: { name: "eslint" } },
      failure: { kind: "team-config-unloadable", detail: "eslint.config.mjs threw" },
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        kind: "engine-failed",
        engine: { named: "engine", engine: { name: "eslint" } },
        failure: { kind: "team-config-unloadable", detail: "eslint.config.mjs threw" },
      },
    });
  });

  it("reads refused records back with each refusal's file and issues", () => {
    const parsed = runLoadFailureSchema.safeParse({
      kind: "records-refused",
      refusals: [
        {
          kind: "document-refused",
          file: "hone-records/debt/claimed-type.json",
          issues: [{ path: ["records", 0, "file"], message: "Required" }],
        },
      ],
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        kind: "records-refused",
        refusals: [
          {
            kind: "document-refused",
            file: repoPathOf("hone-records/debt/claimed-type.json"),
            issues: [{ path: ["records", 0, "file"], message: "Required" }],
          },
        ],
      },
    });
  });

  it("reads a symptom no catalogue holds back with its address", () => {
    const parsed = runLoadFailureSchema.safeParse({
      kind: "symptom-unheld",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
    });
  });

  it("refuses a kind no run load failure has", () => {
    const parsed = runLoadFailureSchema.safeParse({ kind: "engine-exploded" });

    expect(parsed).toMatchObject({ success: false });
  });
});
