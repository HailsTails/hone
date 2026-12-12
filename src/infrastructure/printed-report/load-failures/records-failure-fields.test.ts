import { assert, describe, expect, it } from "vitest";

import type { HoneRecordsFailure } from "../../../domain/records/hone-records-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";

describe("mapHoneRecordsFailureToFields, a records folder that could not be read", () => {
  it("words an unreadable folder", () => {
    const folder = createRepoPath("hone-records/debt");
    assert(folder.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "records-folder-unreadable", folder: folder.value, detail: "EACCES" },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(["records-folder-unreadable", "hone-records/debt", "EACCES"]);
  });

  it("words an unreadable file", () => {
    const file = createRepoPath("hone-records/debt/claimed-type.json");
    assert(file.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "records-file-unreadable", file: file.value, detail: "EACCES" },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "records-file-unreadable",
      "hone-records/debt/claimed-type.json",
      "EACCES",
    ]);
  });

  it("words a file that is not JSON, named with a space", () => {
    const file = createRepoPath("hone-records/debt/claimed type.json");
    assert(file.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "records-file-not-json", file: file.value, detail: "Unexpected token" },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "records-file-not-json",
      '"hone-records/debt/claimed type.json"',
      "Unexpected token",
    ]);
  });

  it("words a file that is not a records file", () => {
    const file = createRepoPath("hone-records/notes.md");
    assert(file.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "not-a-records-file", file: file.value },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "not-a-records-file",
      "hone-records/notes.md:",
      "a records file is dependency-records.json, or a .json file named for its symptom, or for its recipe in deviations, inside the folder authorised-locations, debt or deviations of hone-records; move this file to where its kind belongs, or out of hone-records if it holds no records",
    ]);
  });

  it("words a name no repository path can hold", () => {
    const folder = createRepoPath("hone-records/debt");
    assert(folder.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "not-a-records-name", folder: folder.value, name: "a\\b.json" },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "not-a-records-name",
      "hone-records/debt",
      '"a\\\\b.json":',
      "no repository path can hold that name; rename it",
    ]);
  });

  it("words git failing to list the folder", () => {
    const failure: HoneRecordsFailure = {
      kind: "records-folder",
      failure: { kind: "git-failed", command: "git ls-files", detail: "not a git repository" },
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(["git-failed", "not a git repository"]);
  });
});

describe("mapHoneRecordsFailureToFields, records documents refused", () => {
  it("words a refused document and a misplaced file", () => {
    const paths = everyOk({
      entries: [
        "hone-records/debt/claimed-type.json",
        "hone-records/debt/claimed type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [refusedFile, misplacedFile] = paths.value;
    const failure: HoneRecordsFailure = {
      kind: "records-documents",
      refusals: [
        {
          kind: "document-refused",
          file: refusedFile,
          issues: [
            { path: ["records", 0, "file"], message: "expected a repository path" },
            { path: [], message: "expected version 2" },
          ],
        },
        { kind: "not-a-records-file", file: misplacedFile },
      ],
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "records-refused",
      'hone-records/debt/claimed-type.json document-refused records.0.file: expected a repository path, document: expected version 2; "hone-records/debt/claimed type.json" not-a-records-file',
    ]);
  });

  it("words records of a rule set no check comes from", () => {
    const file = createRepoPath("hone-records/acme/debt/console-output.json");
    assert(file.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const failure: HoneRecordsFailure = {
      kind: "records-documents",
      refusals: [{ kind: "unknown-rule-set", file: file.value, ruleSet: acme.value }],
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "records-refused",
      "hone-records/acme/debt/console-output.json unknown-rule-set acme: no check this run reads comes from that rule set; declare it in hone.config.json and list its checks, or remove its records",
    ]);
  });
});
