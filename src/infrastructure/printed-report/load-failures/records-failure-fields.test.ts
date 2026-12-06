import { assert, describe, expect, it } from "vitest";

import type { HoneRecordsFailure } from "../../../domain/records/hone-records-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";

const HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON = "hone-records/debt/claimed-type.json";

const HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON_QUOTED = "hone-records/debt/claimed type.json";

const HONE_RECORDS_ACME_DEBT_CONSOLE_OUTPUT_JSON = "hone-records/acme/debt/console-output.json";

const DOCUMENT_FILES = [
  HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON,
  HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON_QUOTED,
  HONE_RECORDS_ACME_DEBT_CONSOLE_OUTPUT_JSON,
] as const;

const createDocumentPaths = (paths: readonly RepoPath[]) => {
  const [claimedTypeJson, claimedTypeJsonQuoted, consoleOutputJson] = paths;
  return { claimedTypeJson, claimedTypeJsonQuoted, consoleOutputJson };
};

const HONE_RECORDS_DEBT = "hone-records/debt";

const HONE_RECORDS_NOTES_MD = "hone-records/notes.md";

const FOLDER_FILES = [
  HONE_RECORDS_DEBT,
  HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON,
  HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON_QUOTED,
  HONE_RECORDS_NOTES_MD,
] as const;

const createFolderPaths = (paths: readonly RepoPath[]) => {
  const [debt, claimedTypeJson, claimedTypeJsonQuoted, notesMd] = paths;
  return { debt, claimedTypeJson, claimedTypeJsonQuoted, notesMd };
};

describe("mapHoneRecordsFailureToFields, a records folder that could not be read", () => {
  it.each<{
    readonly name: string;
    readonly failure: HoneRecordsFailure;
    readonly fields: readonly string[];
  }>([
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

  it.each([
    {
      name: "an unreadable folder",
      failureOver: (paths: { readonly debt: RepoPath }): HoneRecordsFailure => ({
        kind: "records-folder",
        failure: {
          kind: "records-folder-unreadable",
          folder: paths.debt,
          detail: "EACCES",
        },
      }),
      fields: ["records-folder-unreadable", "hone-records/debt", "EACCES"],
    },
    {
      name: "an unreadable file",
      failureOver: (paths: { readonly claimedTypeJson: RepoPath }): HoneRecordsFailure => ({
        kind: "records-folder",
        failure: {
          kind: "records-file-unreadable",
          file: paths.claimedTypeJson,
          detail: "EACCES",
        },
      }),
      fields: ["records-file-unreadable", "hone-records/debt/claimed-type.json", "EACCES"],
    },
    {
      name: "a file that is not JSON, named with a space",
      failureOver: (paths: { readonly claimedTypeJsonQuoted: RepoPath }): HoneRecordsFailure => ({
        kind: "records-folder",
        failure: {
          kind: "records-file-not-json",
          file: paths.claimedTypeJsonQuoted,
          detail: "Unexpected token",
        },
      }),
      fields: [
        "records-file-not-json",
        '"hone-records/debt/claimed type.json"',
        "Unexpected token",
      ],
    },
    {
      name: "a file that is not a records file",
      failureOver: (paths: { readonly notesMd: RepoPath }): HoneRecordsFailure => ({
        kind: "records-folder",
        failure: { kind: "not-a-records-file", file: paths.notesMd },
      }),
      fields: [
        "not-a-records-file",
        "hone-records/notes.md:",
        "a records file is dependency-records.json, or a .json file named for its symptom, or for its recipe in deviations, inside the folder authorised-locations, debt or deviations of hone-records; move this file to where its kind belongs, or out of hone-records if it holds no records",
      ],
    },
    {
      name: "a name no repository path can hold",
      failureOver: (paths: { readonly debt: RepoPath }): HoneRecordsFailure => ({
        kind: "records-folder",
        failure: {
          kind: "not-a-records-name",
          folder: paths.debt,
          name: "a\\b.json",
        },
      }),
      fields: [
        "not-a-records-name",
        "hone-records/debt",
        '"a\\\\b.json":',
        "no repository path can hold that name; rename it",
      ],
    },
  ] as const)("words $name", ({ failureOver, fields }) => {
    const built = everyOk({ entries: FOLDER_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const failure = failureOver(createFolderPaths(built.value));

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});

describe("mapHoneRecordsFailureToFields, records documents refused", () => {
  it.each([
    {
      name: "a refused document and a misplaced file",
      failureOver: (paths: {
        readonly claimedTypeJson: RepoPath;
        readonly claimedTypeJsonQuoted: RepoPath;
      }): HoneRecordsFailure => ({
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: paths.claimedTypeJson,
            issues: [
              { path: ["records", 0, "file"], message: "expected a repository path" },
              { path: [], message: "expected version 2" },
            ],
          },
          { kind: "not-a-records-file", file: paths.claimedTypeJsonQuoted },
        ],
      }),
      fields: [
        "records-refused",
        'hone-records/debt/claimed-type.json document-refused records.0.file: expected a repository path, document: expected version 2; "hone-records/debt/claimed type.json" not-a-records-file',
      ],
    },
    {
      name: "records of a rule set no check comes from",
      failureOver: (paths: { readonly consoleOutputJson: RepoPath }): HoneRecordsFailure => ({
        kind: "records-documents",
        refusals: [
          {
            kind: "unknown-rule-set",
            file: paths.consoleOutputJson,
            ruleSet: ruleSetNameOf("acme"),
          },
        ],
      }),
      fields: [
        "records-refused",
        "hone-records/acme/debt/console-output.json unknown-rule-set acme: no check this run reads comes from that rule set; declare it in hone.config.json and list its checks, or remove its records",
      ],
    },
  ] as const)("words $name", ({ failureOver, fields }) => {
    const built = everyOk({ entries: DOCUMENT_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const failure = failureOver(createDocumentPaths(built.value));

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
