import { describe, expect, it } from "vitest";

import { OUTDATED_FORMS } from "../../../../domain/report/run-load-failure.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { runLoadFailureSchema } from "./run-load-failure-schema.ts";

describe("runLoadFailureSchema, a no-new-findings run that lacks a landing commit", () => {
  it("reads it back from the settings context", () => {
    const failure = { context: "settings", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses it from the shared context", () => {
    const failure = { context: "shared", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

describe("runLoadFailureSchema, a failure no context owns yet", () => {
  it("reads a load failure back with its kind", () => {
    const failure = { context: "shared", failure: { kind: "config-absent", repo: "/repo" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a stale projection back with the project command and the file", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: "hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a stale projection failure for an obsolete output", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "file",
          engine: { name: "eslint" },
          state: "left-over",
          file: "hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an out-of-date package projection with its recovery command", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "slice",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: "packages/web/hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a check missing from its engine back with its address and mechanism", () => {
    const failure = {
      context: "shared",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a symptom no catalogue holds back with its address", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an item whose facts sit in its page back with its path", () => {
    const failure = {
      context: "shared",
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each(OUTDATED_FORMS)("reads an upgrade needed for the %s back with its path", (outdated) => {
    const failure = {
      context: "shared",
      failure: { kind: "upgrade-needed", path: "/repo/hone.config.json", outdated },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a kind no shared failure has", () => {
    const failure = { context: "shared", failure: { kind: "engine-exploded" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

describe("runLoadFailureSchema, a failure a context owns", () => {
  it("reads an engine's failure back under the engines", () => {
    const failure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [{ kind: "team-config-unloadable", detail: "eslint.config.mjs threw" }],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a check choice back under the settings", () => {
    const failure = {
      context: "settings",
      failure: { kind: "unknown-check", address: "claimed-type#casts" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads refused records back under the records", () => {
    const failure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: "hone-records/debt/claimed-type.json",
            issues: [{ path: ["records", 0, "file"], message: "Required" }],
          },
        ],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a refused base back under the change", () => {
    const failure = {
      context: "change",
      failure: { kind: "default-branch-unreadable", remote: "origin" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a context no run load failure has", () => {
    const failure = { context: "weather", failure: { kind: "config-absent", repo: "/repo" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});
