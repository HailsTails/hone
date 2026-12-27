import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import {
  createRunLoadFailure,
  type RunLoadFailure,
  type RunLoadFailureSource,
} from "./run-load-failure.ts";

type TaggedRow = {
  readonly name: string;
  readonly source: RunLoadFailureSource;
  readonly failure: RunLoadFailure;
};

describe("createRunLoadFailure, a base the change refuses", () => {
  it("tags a revision with no merge base with HEAD as the change's", () => {
    const tagged = createRunLoadFailure({
      source: { kind: "revision-without-merge-base", revision: "origin/main" },
    });

    expect(tagged).toEqual({
      context: "change",
      failure: { kind: "revision-without-merge-base", revision: "origin/main" },
    });
  });
});

describe("createRunLoadFailure, a failure the rule sets own", () => {
  it.each<TaggedRow>([
    {
      name: "rule-sets-share-a-check",
      source: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "acme"],
      },
      failure: {
        context: "rule-sets",
        failure: {
          kind: "rule-sets-share-a-check",
          check: "loop-keyword#loops",
          ruleSets: ["hone", "acme"],
        },
      },
    },
    {
      name: "unknown-rule-set",
      source: { kind: "unknown-rule-set", name: "acme" },
      failure: { context: "rule-sets", failure: { kind: "unknown-rule-set", name: "acme" } },
    },
    {
      name: "rule-set-invalid",
      source: {
        kind: "rule-set-invalid",
        path: "/repo/acme/names.json",
        fault: { kind: "path-not-in-repository", file: "/elsewhere/names.json" },
      },
      failure: {
        context: "rule-sets",
        failure: {
          kind: "rule-set-invalid",
          path: "/repo/acme/names.json",
          fault: { kind: "path-not-in-repository", file: "/elsewhere/names.json" },
        },
      },
    },
    {
      name: "rule-set-not-upgraded",
      source: { kind: "rule-set-not-upgraded", path: "/repo/acme" },
      failure: {
        context: "rule-sets",
        failure: { kind: "rule-set-not-upgraded", path: "/repo/acme" },
      },
    },
    {
      name: "rule-set-half-upgraded",
      source: { kind: "rule-set-half-upgraded", path: "/repo/acme", files: ["/repo/acme/a.json"] },
      failure: {
        context: "rule-sets",
        failure: {
          kind: "rule-set-half-upgraded",
          path: "/repo/acme",
          files: ["/repo/acme/a.json"],
        },
      },
    },
  ])("tags $name as the rule sets'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a version 1 selection failure", () => {
  it.each<TaggedRow>([
    {
      name: "mechanism-not-allowed",
      source: { kind: "mechanism-not-allowed", address: "loop-keyword#loops", mechanism: "walker" },
      failure: {
        context: "version-one",
        failure: {
          kind: "mechanism-not-allowed",
          address: "loop-keyword#loops",
          mechanism: "walker",
        },
      },
    },
    {
      name: "piece-missing",
      source: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      failure: {
        context: "version-one",
        failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      },
    },
  ])("tags $name as version 1's", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a failure of a content file", () => {
  it.each<TaggedRow>([
    {
      name: "an unreadable file",
      source: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      failure: {
        context: "files",
        failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      },
    },
    {
      name: "a malformed file",
      source: {
        kind: "file-malformed",
        path: "hone.config.json",
        detail: { kind: "unconverted", text: "checks: expected an array" },
      },
      failure: {
        context: "files",
        failure: {
          kind: "file-malformed",
          path: "hone.config.json",
          detail: { kind: "unconverted", text: "checks: expected an array" },
        },
      },
    },
    {
      name: "an unwritable file",
      source: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EROFS" },
      failure: {
        context: "files",
        failure: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EROFS" },
      },
    },
    {
      name: "an install without its symptom catalogue",
      source: { kind: "symptom-catalogue-absent", path: "/install/rules" },
      failure: {
        context: "files",
        failure: { kind: "symptom-catalogue-absent", path: "/install/rules" },
      },
    },
    {
      name: "an unsupported version",
      source: { kind: "unsupported-version", path: "rules/CD-1/discipline.json", found: 3 },
      failure: {
        context: "files",
        failure: { kind: "unsupported-version", path: "rules/CD-1/discipline.json", found: 3 },
      },
    },
  ])("tags $name as the files'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });

  it("tags an item whose facts sit in its page as the files'", () => {
    const tagged = createRunLoadFailure({
      source: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    });

    expect(tagged).toEqual({
      context: "files",
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    });
  });
});

describe("createRunLoadFailure, a failure the command line owns", () => {
  it.each<TaggedRow>([
    {
      name: "invalid arguments",
      source: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
      failure: {
        context: "command-line",
        failure: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
      },
    },
    {
      name: "an install root that does not resolve",
      source: {
        kind: "install-root-unresolvable",
        url: "file:///hone/src/hone.ts",
        cause: { kind: "root-not-absolute", foldersAbove: 2 },
      },
      failure: {
        context: "command-line",
        failure: {
          kind: "install-root-unresolvable",
          url: "file:///hone/src/hone.ts",
          cause: { kind: "root-not-absolute", foldersAbove: 2 },
        },
      },
    },
    {
      name: "an unexpected error",
      source: { kind: "unexpected-error", detail: "the measurement child stopped" },
      failure: {
        context: "command-line",
        failure: { kind: "unexpected-error", detail: "the measurement child stopped" },
      },
    },
  ])("tags $name as the command line's", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });

  it("tags a command not ready yet as the command line's", () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const source: RunLoadFailureSource = {
      kind: "not-ready-yet",
      what: { thing: "command", command: "prune-debt" },
      settingsFile: settingsFile.value,
    };

    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual({ context: "command-line", failure: source });
  });
});

describe("createRunLoadFailure, a failure the engines own", () => {
  it.each<TaggedRow>([
    {
      name: "a missing engine",
      source: { kind: "engine-missing", engine: "oxlint" },
      failure: { context: "engines", failure: { kind: "engine-missing", engine: "oxlint" } },
    },
    {
      name: "a check its engine does not hold",
      source: { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
      failure: {
        context: "engines",
        failure: { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
      },
    },
    {
      name: "an invalid engine",
      source: {
        kind: "engine-invalid",
        engine: "walker",
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no run" },
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-invalid",
          engine: "walker",
          fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no run" },
        },
      },
    },
    {
      name: "a failed engine",
      source: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } }],
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } }],
        },
      },
    },
  ])("tags $name as the engines'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a failure the repository owns", () => {
  it("tags a failed git command as the repository's", () => {
    const source: RunLoadFailureSource = {
      kind: "git-failed",
      detail: {
        kind: "git-failed",
        command: "git ls-files",
        fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
      },
    };

    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual({
      context: "repository",
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
        },
      },
    });
  });

  it("tags an untracked config root as the repository's", () => {
    const goneFolder = createRepoPath("packages/gone");
    assert(goneFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const source: RunLoadFailureSource = {
      kind: "config-root-untracked",
      root: goneFolder.value,
      settingsFile: settingsFile.value,
    };

    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual({
      context: "repository",
      failure: {
        kind: "config-root-untracked",
        root: goneFolder.value,
        settingsFile: settingsFile.value,
      },
    });
  });
});

describe("createRunLoadFailure, a check choice the settings refuse", () => {
  it.each<TaggedRow>([
    {
      name: "an unknown check",
      source: { kind: "unknown-check", address: "claimed-type#casts" },
      failure: {
        context: "settings",
        failure: { kind: "unknown-check", address: "claimed-type#casts" },
      },
    },
    {
      name: "an engine the check does not run on",
      source: {
        kind: "engine-not-allowed",
        address: "date-used-directly#clock-sources",
        engine: "eslint",
        engines: ["walker"],
      },
      failure: {
        context: "settings",
        failure: {
          kind: "engine-not-allowed",
          address: "date-used-directly#clock-sources",
          engine: "eslint",
          engines: ["walker"],
        },
      },
    },
    {
      name: "checks given different settings",
      source: {
        kind: "check-settings-differ",
        address: "branch-in-a-test#loops",
        other: "branch-in-a-test#conditionals",
      },
      failure: {
        context: "settings",
        failure: {
          kind: "check-settings-differ",
          address: "branch-in-a-test#loops",
          other: "branch-in-a-test#conditionals",
        },
      },
    },
    {
      name: "a forfeiture override on a check that does not run",
      source: {
        kind: "forfeiture-override-refused",
        address: "long-function#function-length",
        listing: "unlisted",
      },
      failure: {
        context: "settings",
        failure: {
          kind: "forfeiture-override-refused",
          address: "long-function#function-length",
          listing: "unlisted",
        },
      },
    },
    {
      name: "a check reading a convention the settings do not declare",
      source: {
        kind: "convention-undeclared",
        address: "inner-layer-imports-outer#layer-order",
        key: "layers",
      },
      failure: {
        context: "settings",
        failure: {
          kind: "convention-undeclared",
          address: "inner-layer-imports-outer#layer-order",
          key: "layers",
        },
      },
    },
  ])("tags $name as the settings'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, records that could not be read", () => {
  it("tags a records folder that cannot be read as the records'", () => {
    const folder = createRepoPath("hone-records/debt");
    assert(folder.outcome === "ok");
    const source: RunLoadFailureSource = {
      kind: "records-folder",
      failure: { kind: "records-folder-unreadable", folder: folder.value, detail: "EACCES" },
    };

    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual({ context: "records", failure: source });
  });

  it("tags refused records documents as the records'", () => {
    const notesFile = createRepoPath("hone-records/notes.md");
    assert(notesFile.outcome === "ok");
    const refusals = [{ kind: "not-a-records-file", file: notesFile.value }] as const;
    const source: RunLoadFailureSource = { kind: "records-documents", refusals };

    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual({
      context: "records",
      failure: { kind: "records-documents", refusals },
    });
  });
});

describe("createRunLoadFailure, a failure named by the version 1 settings path", () => {
  it.each<TaggedRow>([
    {
      name: "the absent settings file",
      source: { kind: "selection-absent", repo: "/work/shop" },
      failure: { context: "settings", failure: { kind: "config-absent", repo: "/work/shop" } },
    },
    {
      name: "a runner that failed",
      source: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint stopped" } },
        ],
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint stopped" } },
          ],
        },
      },
    },
  ])("hands $name to the version 1 naming", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a failure the catalogue owns", () => {
  it.each<TaggedRow>([
    {
      name: "catalogue-not-read",
      source: {
        kind: "catalogue-not-read",
        path: "rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
      failure: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "rules/typescript/symptoms.json",
          reason: { reason: "absent" },
        },
      },
    },
    {
      name: "symptom-unheld",
      source: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
      failure: {
        context: "catalogue",
        failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
      },
    },
  ])("tags $name as the catalogue's", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a failure the settings file owns", () => {
  it.each<TaggedRow>([
    {
      name: "upgrade-needed",
      source: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      failure: {
        context: "settings",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
    },
    {
      name: "reserved-rule-set-name",
      source: { kind: "reserved-rule-set-name", name: "hone" },
      failure: { context: "settings", failure: { kind: "reserved-rule-set-name", name: "hone" } },
    },
    {
      name: "rule-set-name-collision",
      source: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      failure: {
        context: "settings",
        failure: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      },
    },
  ])("tags $name as the settings'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});
