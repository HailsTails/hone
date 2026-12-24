import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { OUTDATED_FORMS } from "../../../../domain/settings/settings-file-failure.ts";
import { runLoadFailureSchema } from "./run-load-failure-schema.ts";

describe("runLoadFailureSchema, a no-new-findings run that lacks a landing commit", () => {
  it("reads it back from the settings context", () => {
    const failure = { context: "settings", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses it from version 1's context", () => {
    const failure = { context: "version-one", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

describe("runLoadFailureSchema, a version 1 selection failure", () => {
  it("reads a check missing from its engine back with its address and mechanism under version 1", () => {
    const failure = {
      context: "version-one",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a kind no version 1 selection failure has", () => {
    const failure = { context: "version-one", failure: { kind: "engine-exploded" } };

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
        failures: [
          {
            kind: "team-config-unloadable",
            detail: { kind: "parser-text", parser: "eslint", text: "eslint.config.mjs threw" },
          },
        ],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an invalid rule set back with its fault under the rule sets", () => {
    const failure = {
      context: "rule-sets",
      failure: {
        kind: "rule-set-invalid",
        path: "/repo/acme/names.json",
        fault: { kind: "name-without-clause", name: "AC-9#gone", ruleSet: "acme" },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a rule set's failure under version 1's context", () => {
    const failure = {
      context: "version-one",
      failure: { kind: "unknown-rule-set", name: "acme" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it("reads a catalogue unreadable because its rule set needs an upgrade back under the catalogue", () => {
    const failure = {
      context: "catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: { kind: "rule-set-not-upgraded", path: "node_modules/@hailstails/hone" },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a catalogue's failure under version 1's context", () => {
    const failure = {
      context: "version-one",
      failure: { kind: "catalogue-not-read", path: "/install/rules", reason: { reason: "absent" } },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it("reads an unreadable catalogue back with the failure of the file behind it", () => {
    const failure = {
      context: "catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "/install/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-malformed",
            path: "/install/rules/version-one-names.json",
            detail: {
              kind: "version-one-names",
              faults: [{ kind: "check-named-twice", check: "loop-keyword#loops" }],
            },
          },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a symptom no catalogue holds back with its address", () => {
    const failure = {
      context: "catalogue",
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a failed git command back under the repository", () => {
    const failure = {
      context: "repository",
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a repository's failure under version 1's context", () => {
    const parsed = runLoadFailureSchema.safeParse({
      context: "version-one",
      failure: { kind: "config-root-untracked", root: "packages/gone" },
    });

    expect(parsed.success).toBe(false);
  });

  it("reads invalid arguments back with the problem they hold under the command line", () => {
    const failure = {
      context: "command-line",
      failure: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "root-not-absolute", foldersAbove: 2 },
    { kind: "entry-unresolved", detail: "the text is not a file: URL" },
  ])(
    "reads an unresolvable install root's $kind cause back whole under the command line",
    (cause) => {
      const failure = {
        context: "command-line",
        failure: { kind: "install-root-unresolvable", url: "file:///hone/src/hone.ts", cause },
      };

      const parsed = runLoadFailureSchema.safeParse(failure);

      expect(parsed).toEqual({ success: true, data: failure });
    },
  );

  it("refuses a command line failure under version 1's context", () => {
    const parsed = runLoadFailureSchema.safeParse({
      context: "version-one",
      failure: { kind: "unexpected-error", detail: "the measurement child stopped" },
    });

    expect(parsed.success).toBe(false);
  });

  it("reads an item whose facts sit in its page back with its path under the files", () => {
    const failure = {
      context: "files",
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a content file's failure under version 1's context", () => {
    const parsed = runLoadFailureSchema.safeParse({
      context: "version-one",
      failure: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EROFS" },
    });

    expect(parsed.success).toBe(false);
  });

  it("reads a stale projection back with the project command and the file under the projection", () => {
    const failure = {
      context: "projection",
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

  it("reads a stale projection failure for an obsolete output under the projection", () => {
    const failure = {
      context: "projection",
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

  it("reads an out-of-date package projection with its recovery command under the projection", () => {
    const failure = {
      context: "projection",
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

  it("refuses a projection's failure under version 1's context", () => {
    const parsed = runLoadFailureSchema.safeParse({
      context: "version-one",
      failure: { kind: "file-unremovable", file: "hone.eslint.mjs", detail: "EACCES" },
    });

    expect(parsed.success).toBe(false);
  });

  it("reads a refused measurement tree back whole under the measurement", () => {
    const failure = {
      context: "measurement",
      failure: {
        kind: "measurement-tree-refused",
        fields: [{ kind: "field-refused", path: ["tracked"], refusal: { kind: "missing" } }],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a measurement fault under version 1's context", () => {
    const parsed = runLoadFailureSchema.safeParse({
      context: "version-one",
      failure: {
        kind: "measurement-tree-unparseable",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected token q" },
      },
    });

    expect(parsed.success).toBe(false);
  });

  it.each(OUTDATED_FORMS)(
    "reads an upgrade needed for the %s back with its path under the settings",
    (outdated) => {
      const failure = {
        context: "settings",
        failure: { kind: "upgrade-needed", path: "/repo/hone.config.json", outdated },
      };

      const parsed = runLoadFailureSchema.safeParse(failure);

      expect(parsed).toEqual({ success: true, data: failure });
    },
  );

  it("reads a missing settings file back under the settings", () => {
    const failure = { context: "settings", failure: { kind: "config-absent", repo: "/repo" } };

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
            fields: [
              { kind: "field-refused", path: ["records", 0, "file"], refusal: { kind: "missing" } },
            ],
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
