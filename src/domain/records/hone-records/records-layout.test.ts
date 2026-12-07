import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { RuleSetIdentity } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import { namedRecordsFileOf, recordsFileStandingOf } from "./records-layout.ts";

const ACME = { name: ruleSetNameOf("acme") };

describe("recordsFileStandingOf", () => {
  it.each([
    {
      file: "hone-records/debt/text-past-its-reader.json",
      standing: {
        standing: "named",
        ruleSet: TOOL_RULE_SET,
        kind: "debt",
        name: "text-past-its-reader",
      },
    },
    {
      file: "hone-records/authorised-locations/claimed-type.json",
      standing: {
        standing: "named",
        ruleSet: TOOL_RULE_SET,
        kind: "authorised-locations",
        name: "claimed-type",
      },
    },
    {
      file: "hone-records/deviations/stub-with-vi-fn.json",
      standing: {
        standing: "named",
        ruleSet: TOOL_RULE_SET,
        kind: "deviations",
        name: "stub-with-vi-fn",
      },
    },
    {
      file: "hone-records/acme/debt/console-output.json",
      standing: { standing: "named", ruleSet: ACME, kind: "debt", name: "console-output" },
    },
    {
      file: "hone-records/acme/authorised-locations/console-output.json",
      standing: {
        standing: "named",
        ruleSet: ACME,
        kind: "authorised-locations",
        name: "console-output",
      },
    },
    {
      file: "hone-records/dependency-records.json",
      standing: { standing: "single", kind: "dependency-records" },
    },
  ] as const)("reads $file as a records file of its folder", ({ file, standing }) => {
    const recordsFile = createRepoPath(file);
    assert(recordsFile.outcome === "ok");

    const recordsFileStanding = recordsFileStandingOf({ file: recordsFile.value });

    expect(recordsFileStanding).toEqual(standing);
  });

  it.each([
    {
      file: "hone-records/notes.md",
      why: "a file at the top that is not the single file",
    },
    {
      file: "hone-records/debt/claimed-type.txt",
      why: "a file in a kind folder that is not JSON",
    },
    { file: "hone-records/debt/.json", why: "a JSON file with no name" },
    {
      file: "hone-records/carve-outs/claimed-type.json",
      why: "a folder that is not a kind",
    },
    {
      file: "hone-records/debt/acme/claimed-type.json",
      why: "a folder inside a kind folder",
    },
    {
      file: "hone-records/hone/debt/claimed-type.json",
      why: "a rule set folder named for Hone's own rule set, whose records sit at the top",
    },
    {
      file: "hone-records/Acme/debt/claimed-type.json",
      why: "a rule set folder whose name is no rule set name",
    },
    {
      file: "hone-records/debt/debt/claimed-type.json",
      why: "a rule set folder named for a kind folder",
    },
    {
      file: "hone-records/acme/dependency-records.json",
      why: "a single file inside a rule set folder, which holds only kind folders",
    },
    {
      file: "hone-records/acme/debt/nested/claimed-type.json",
      why: "a folder inside a rule set's kind folder",
    },
    {
      file: "discipline-exceptions/authorised-locations/cd-6.json",
      why: "a file outside the records folder",
    },
    { file: "hone-records", why: "the records folder itself" },
  ] as const)("reads $file as no records file: $why", ({ file }) => {
    const recordsFile = createRepoPath(file);
    assert(recordsFile.outcome === "ok");

    const recordsFileStanding = recordsFileStandingOf({ file: recordsFile.value });

    expect(recordsFileStanding).toEqual({ standing: "not-a-records-file" });
  });
});

describe("the records file a record belongs in", () => {
  it("names a kind folder's file after the symptom or recipe it holds", () => {
    const namedRecordsFile = namedRecordsFileOf({
      ruleSet: TOOL_RULE_SET,
      kind: "authorised-locations",
      name: "claimed-type",
    });

    expect(namedRecordsFile).toEqual({
      outcome: "ok",
      value: "hone-records/authorised-locations/claimed-type.json",
    });
  });

  it("names a team's kind folder's file inside its rule set's folder", () => {
    const namedRecordsFile = namedRecordsFileOf({
      ruleSet: ACME,
      kind: "debt",
      name: "console-output",
    });

    expect(namedRecordsFile).toEqual({
      outcome: "ok",
      value: "hone-records/acme/debt/console-output.json",
    });
  });

  it.each([{ name: "/x" }, { name: "../claimed-type" }, { name: "claimed-type\n" }, { name: "" }])(
    "names no file for a name written $name, without throwing",
    ({ name }) => {
      const namedRecordsFile = namedRecordsFileOf({ ruleSet: TOOL_RULE_SET, kind: "debt", name });

      expect(namedRecordsFile).toEqual({
        outcome: "failed",
        error: { kind: "not-a-records-name", folder: "hone-records/debt", name },
      });
    },
  );

  it("carries a team's folder in the failure for a name it cannot hold", () => {
    const namedRecordsFile = namedRecordsFileOf({ ruleSet: ACME, kind: "debt", name: "../x" });

    expect(namedRecordsFile).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-name", folder: "hone-records/acme/debt", name: "../x" },
    });
  });
});
