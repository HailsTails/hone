import { assert, describe, expect, it } from "vitest";

import type { HeldCheck } from "../../language-layer/rule-content.ts";
import type { SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { areRepoPaths } from "../../repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { listRecordsFollowingRenames } from "./records-on-vendored-edits.ts";

const EDIT_INSIDE_VENDORED_CODE: SymptomAddress = {
  ruleSet: TOOL_RULE_SET,
  name: "edit-inside-vendored-code",
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const CHECKS: readonly HeldCheck<"recipes">[] = [
  {
    name: "vendored-changes",
    symptom: EDIT_INSIDE_VENDORED_CODE,
    page: "edit-inside-vendored-code/vendored-changes.md",
    engines: [],
    forms: [],
    findingSpecifics: [],
    heldSymptom: { recipes: [] },
  },
  {
    name: "cast-expressions",
    symptom: CLAIMED_TYPE,
    page: "claimed-type/cast-expressions.md",
    engines: [],
    forms: [],
    findingSpecifics: [],
    heldSymptom: { recipes: [] },
  },
];

const createDebt = (request: {
  readonly symptom: SymptomAddress;
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: 0 },
  record: {
    kind: "debt",
    symptom: request.symptom,
    reach: { reaches: "whole-symptom" },
    file: request.file,
    holding: { held: "stated" },
  },
});

describe("listRecordsFollowingRenames", () => {
  it("leaves out the record of a check that reads vendored, on a file the change edits in a vendored folder", () => {
    const paths = {
      recordsFile: "hone-records/debt/edit-inside-vendored-code.json",
      file: "vendor/acme/client.ts",
    };
    assert(areRepoPaths(paths));

    const following = listRecordsFollowingRenames({
      records: [createDebt({ symptom: EDIT_INSIDE_VENDORED_CODE, ...paths })],
      checks: CHECKS,
      vendoredEdits: {
        readers: ["edit-inside-vendored-code#vendored-changes"],
        files: [paths.file],
      },
    });

    expect(following).toEqual([]);
  });

  it.each([
    {
      name: "of that check on a file the change does not edit",
      symptom: EDIT_INSIDE_VENDORED_CODE,
      file: "vendor/acme/retries.ts",
    },
    {
      name: "of a check that does not read vendored, on the edited file",
      symptom: CLAIMED_TYPE,
      file: "vendor/acme/client.ts",
    },
  ])("keeps the record $name", ({ symptom, file }) => {
    const paths = {
      recordsFile: "hone-records/debt/records.json",
      edited: "vendor/acme/client.ts",
      file,
    };
    assert(areRepoPaths(paths));
    const debt = createDebt({ symptom, recordsFile: paths.recordsFile, file: paths.file });

    const following = listRecordsFollowingRenames({
      records: [debt],
      checks: CHECKS,
      vendoredEdits: {
        readers: ["edit-inside-vendored-code#vendored-changes"],
        files: [paths.edited],
      },
    });

    expect(following).toEqual([debt]);
  });
});
