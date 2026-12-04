import { describe, expect, it } from "vitest";

import type { HoneRecordsFailure } from "../../../domain/records/hone-records-failure.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";

describe("mapHoneRecordsFailureToFields, a records folder that could not be read", () => {
  it.each<{
    readonly name: string;
    readonly failure: HoneRecordsFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "an unreadable folder",
      failure: {
        kind: "records-folder",
        failure: {
          kind: "records-folder-unreadable",
          folder: repoPathOf("hone-records/debt"),
          detail: "EACCES",
        },
      },
      fields: ["records-folder-unreadable", "hone-records/debt", "EACCES"],
    },
    {
      name: "an unreadable file",
      failure: {
        kind: "records-folder",
        failure: {
          kind: "records-file-unreadable",
          file: repoPathOf("hone-records/debt/claimed-type.json"),
          detail: "EACCES",
        },
      },
      fields: ["records-file-unreadable", "hone-records/debt/claimed-type.json", "EACCES"],
    },
    {
      name: "a file that is not JSON, named with a space",
      failure: {
        kind: "records-folder",
        failure: {
          kind: "records-file-not-json",
          file: repoPathOf("hone-records/debt/claimed type.json"),
          detail: "Unexpected token",
        },
      },
      fields: [
        "records-file-not-json",
        '"hone-records/debt/claimed type.json"',
        "Unexpected token",
      ],
    },
    {
      name: "a file that is not a records file",
      failure: {
        kind: "records-folder",
        failure: { kind: "not-a-records-file", file: repoPathOf("hone-records/notes.md") },
      },
      fields: [
        "not-a-records-file",
        "hone-records/notes.md:",
        "a records file is dependency-records.json, or a .json file named for its symptom, or for its recipe in deviations, inside the folder authorised-locations, debt or deviations of hone-records; move this file to where its kind belongs, or out of hone-records if it holds no records",
      ],
    },
    {
      name: "a name no repository path can hold",
      failure: {
        kind: "records-folder",
        failure: {
          kind: "not-a-records-name",
          folder: repoPathOf("hone-records/debt"),
          name: "a\\b.json",
        },
      },
      fields: [
        "not-a-records-name",
        "hone-records/debt",
        '"a\\\\b.json":',
        "no repository path can hold that name; rename it",
      ],
    },
    {
      name: "git failing to list the folder",
      failure: {
        kind: "records-folder",
        failure: { kind: "git-failed", command: "git ls-files", detail: "not a git repository" },
      },
      fields: ["git-failed", "not a git repository"],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});

describe("mapHoneRecordsFailureToFields, records documents refused", () => {
  it.each<{
    readonly name: string;
    readonly failure: HoneRecordsFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "a refused document and a misplaced file",
      failure: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: repoPathOf("hone-records/debt/claimed-type.json"),
            issues: [
              { path: ["records", 0, "file"], message: "expected a repository path" },
              { path: [], message: "expected version 2" },
            ],
          },
          { kind: "not-a-records-file", file: repoPathOf("hone-records/debt/claimed type.json") },
        ],
      },
      fields: [
        "records-refused",
        'hone-records/debt/claimed-type.json document-refused records.0.file: expected a repository path, document: expected version 2; "hone-records/debt/claimed type.json" not-a-records-file',
      ],
    },
    {
      name: "records of a rule set no check comes from",
      failure: {
        kind: "records-documents",
        refusals: [
          {
            kind: "unknown-rule-set",
            file: repoPathOf("hone-records/acme/debt/console-output.json"),
            ruleSet: ruleSetNameOf("acme"),
          },
        ],
      },
      fields: [
        "records-refused",
        "hone-records/acme/debt/console-output.json unknown-rule-set acme: no check this run reads comes from that rule set; declare it in hone.config.json and list its checks, or remove its records",
      ],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
