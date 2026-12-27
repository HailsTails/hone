import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import {
  createNamedRecordsFile,
  createPlacedRecordsFile,
  createRecordsPathBeneath,
  mapRecordsFileToStanding,
} from "./records-layout.ts";

const ACME_TEXT = { name: "acme" };

const RECORDS_FOLDER = "hone-records";

const HANDED_FOLDER = "config/records";

describe("mapRecordsFileToStanding", () => {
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
      standing: { standing: "named", ruleSet: ACME_TEXT, kind: "debt", name: "console-output" },
    },
    {
      file: "hone-records/acme/authorised-locations/console-output.json",
      standing: {
        standing: "named",
        ruleSet: ACME_TEXT,
        kind: "authorised-locations",
        name: "console-output",
      },
    },
    {
      file: "hone-records/dependency-records.json",
      standing: { standing: "single", kind: "dependency-records" },
    },
  ] as const)("reads $file as a records file of its folder", ({ file, standing }) => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const recordsFile = createRepoPath(file);
    assert(recordsFile.outcome === "ok");

    const recordsFileStanding = mapRecordsFileToStanding({
      recordsFolder: recordsFolder.value,
      file: recordsFile.value,
    });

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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const recordsFile = createRepoPath(file);
    assert(recordsFile.outcome === "ok");

    const recordsFileStanding = mapRecordsFileToStanding({
      recordsFolder: recordsFolder.value,
      file: recordsFile.value,
    });

    expect(recordsFileStanding).toEqual({ standing: "not-a-records-file" });
  });

  it("reads a records file under the records folder it is handed", () => {
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("config/records/acme/debt/console-output.json");
    assert(file.outcome === "ok");

    const recordsFileStanding = mapRecordsFileToStanding({
      recordsFolder: recordsFolder.value,
      file: file.value,
    });

    expect(recordsFileStanding).toEqual({
      standing: "named",
      ruleSet: ACME_TEXT,
      kind: "debt",
      name: "console-output",
    });
  });

  it("reads a file in the default records folder as no records file when handed another", () => {
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("hone-records/debt/console-output.json");
    assert(file.outcome === "ok");

    const recordsFileStanding = mapRecordsFileToStanding({
      recordsFolder: recordsFolder.value,
      file: file.value,
    });

    expect(recordsFileStanding).toEqual({ standing: "not-a-records-file" });
  });

  it("reads a sibling folder that shares the records folder's name as its start as no records file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const file = createRepoPath("hone-records-old/debt/console-output.json");
    assert(file.outcome === "ok");

    const recordsFileStanding = mapRecordsFileToStanding({
      recordsFolder: recordsFolder.value,
      file: file.value,
    });

    expect(recordsFileStanding).toEqual({ standing: "not-a-records-file" });
  });
});

describe("createRecordsPathBeneath", () => {
  it("names the path of an entry beneath a records folder", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const recordsPath = createRecordsPathBeneath({ folder: recordsFolder.value, name: "acme" });

    expect(recordsPath).toEqual({ outcome: "ok", value: "hone-records/acme" });
  });

  it.each([{ name: ".." }, { name: "." }, { name: "" }, { name: "a\\b" }])(
    "names no path for an entry written $name, and carries the folder it sat in",
    ({ name }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");

      const recordsPath = createRecordsPathBeneath({ folder: recordsFolder.value, name });

      expect(recordsPath).toEqual({
        outcome: "failed",
        error: { kind: "not-a-records-name", folder: "hone-records", name },
      });
    },
  );
});

describe("createNamedRecordsFile", () => {
  it("names a team's kind folder's file under the records folder it is handed", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const namedRecordsFile = createNamedRecordsFile({
      recordsFolder: recordsFolder.value,
      ruleSet: { name: acme.value },
      kind: "debt",
      name: "console-output",
    });

    expect(namedRecordsFile).toEqual({
      outcome: "ok",
      value: "config/records/acme/debt/console-output.json",
    });
  });
});

describe("the records file a record belongs in", () => {
  it("names a kind folder's file after the symptom or recipe it holds", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const namedRecordsFile = createNamedRecordsFile({
      recordsFolder: recordsFolder.value,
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
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const namedRecordsFile = createNamedRecordsFile({
      recordsFolder: recordsFolder.value,
      ruleSet: { name: acme.value },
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
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");

      const namedRecordsFile = createNamedRecordsFile({
        recordsFolder: recordsFolder.value,
        ruleSet: TOOL_RULE_SET,
        kind: "debt",
        name,
      });

      expect(namedRecordsFile).toEqual({
        outcome: "failed",
        error: { kind: "not-a-records-name", folder: "hone-records/debt", name },
      });
    },
  );

  it("carries a team's folder in the failure for a name it cannot hold", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const namedRecordsFile = createNamedRecordsFile({
      recordsFolder: recordsFolder.value,
      ruleSet: { name: acme.value },
      kind: "debt",
      name: "../x",
    });

    expect(namedRecordsFile).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-name", folder: "hone-records/acme/debt", name: "../x" },
    });
  });
});

describe("createPlacedRecordsFile", () => {
  it.each([
    {
      file: "hone-records/debt/claimed-type.json",
      placed: { outcome: "ok", value: "hone-records/debt/claimed-type.json" },
    },
    {
      file: "hone-records/debt/other.json",
      placed: {
        outcome: "failed",
        error: { kind: "misplaced", belongsIn: "hone-records/debt/claimed-type.json" },
      },
    },
  ] as const)(
    "places a record found in $file by the file its symptom names",
    ({ file, placed }) => {
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const foundIn = createRepoPath(file);
      assert(foundIn.outcome === "ok");

      const placedFile = createPlacedRecordsFile({
        recordsFolder: recordsFolder.value,
        file: foundIn.value,
        ruleSet: TOOL_RULE_SET,
        kind: "debt",
        name: "claimed-type",
      });

      expect(placedFile).toEqual(placed);
    },
  );

  it("places a team's deviation in its rule set's deviations folder", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const foundIn = createRepoPath("hone-records/acme/deviations/stub.json");
    assert(foundIn.outcome === "ok");

    const placedFile = createPlacedRecordsFile({
      recordsFolder: recordsFolder.value,
      file: foundIn.value,
      ruleSet: { name: acme.value },
      kind: "deviations",
      name: "stub",
    });

    expect(placedFile).toEqual({ outcome: "ok", value: "hone-records/acme/deviations/stub.json" });
  });

  it("refuses a name no records file can carry before judging where it sits", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const foundIn = createRepoPath("hone-records/debt/claimed-type.json");
    assert(foundIn.outcome === "ok");

    const placedFile = createPlacedRecordsFile({
      recordsFolder: recordsFolder.value,
      file: foundIn.value,
      ruleSet: TOOL_RULE_SET,
      kind: "debt",
      name: "Claimed Type",
    });

    expect(placedFile).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-name", folder: "hone-records/debt", name: "Claimed Type" },
    });
  });
});
