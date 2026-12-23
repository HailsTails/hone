import { assert, describe, expect, it } from "vitest";

import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { TeamConfigFault } from "../../../domain/runner/team-config-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { TEAM_CONFIG_FAULT_FIELDS } from "./team-config-fault-fields.ts";

describe("TEAM_CONFIG_FAULT_FIELDS", () => {
  it.each<{ readonly fault: TeamConfigFault; readonly carried: RegExp }>([
    {
      fault: { kind: "parser-text", parser: "eslint", text: "Unexpected token" },
      carried: /^Unexpected token$/u,
    },
    {
      fault: { kind: "root-config-missing", settingsFile: "disciplines.json" },
      carried: /\bnearest-to-file in disciplines\.json\b/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({ table: TEAM_CONFIG_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });

  it.each([
    {
      fault: { kind: "file-config-missing", projectionFile: "hone.eslint.ts" },
      carried: /\bsrc\/a\.ts\b.*\bhone\.eslint\.ts\b/u,
    },
    {
      fault: {
        kind: "file-config-unlocated",
        thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
      },
      carried: /\bsrc\/a\.ts\b.*\bboom\. /u,
    },
    {
      fault: {
        kind: "file-config-unlocated",
        thrown: { kind: "parser-text", parser: "eslint", text: "boom." },
      },
      carried: /\bsrc\/a\.ts\b.*\bboom\. /u,
    },
    {
      fault: {
        kind: "file-config-unloadable",
        configFile: "/above/eslint.config.mjs",
        thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
      },
      carried: /^\/above\/eslint\.config\.mjs\b.*\bsrc\/a\.ts\b.*\bboom\. /u,
    },
  ] as const)(
    "gives $fault.kind with its file and the data it carries, what ESLint threw ending in one full stop",
    ({ fault, carried }) => {
      const file = createRepoPath("src/a.ts");
      assert(file.outcome === "ok");
      const failure: TeamConfigFault = { ...fault, file: file.value };

      const text = mapFailureToText({ table: TEAM_CONFIG_FAULT_FIELDS, wording: { failure } });

      expect(text).toMatch(carried);
    },
  );

  it("points a file no config applies to at the page that shows one", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const page = mapDocPageToText({ page: DOC_PAGES.eslintChecks });

    const text = mapFailureToText({
      table: TEAM_CONFIG_FAULT_FIELDS,
      wording: {
        failure: {
          kind: "file-config-missing",
          file: file.value,
          projectionFile: "hone.eslint.ts",
        },
      },
    });

    expect(text).toContain(page);
  });

  it("gives a folder's unloadable config with the folder to exclude and the settings file that excludes it", () => {
    const file = createRepoPath("fixtures/bad/b.ts");
    assert(file.outcome === "ok");
    const configFile = createRepoPath("fixtures/bad/eslint.config.mjs");
    assert(configFile.outcome === "ok");

    const text = mapFailureToText({
      table: TEAM_CONFIG_FAULT_FIELDS,
      wording: {
        failure: {
          kind: "folder-config-unloadable",
          file: file.value,
          configFile: configFile.value,
          thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
          folder: "fixtures/bad",
          settingsFile: "disciplines.json",
        },
      },
    });

    expect(text).toMatch(
      /^fixtures\/bad\/eslint\.config\.mjs\b.*\bfixtures\/bad\/b\.ts\b.*\bboom\. .*\bfixtures\/bad holds\b.*\bdisciplines\.json\b/u,
    );
  });
});
