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
      expect.stringMatching(
        /\bdependency-records\.json\b.*\bauthorised-locations\b.*\bdebt\b.*\bdeviations\b.*\bhone-records\b/u,
      ),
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
      expect.any(String),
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
          fields: [
            {
              kind: "field-refused",
              path: ["records", 0, "file"],
              refusal: { kind: "list-too-short", minimum: 7 },
            },
            { kind: "field-refused", path: ["version"], refusal: { kind: "missing" } },
          ],
        },
        { kind: "not-a-records-file", file: misplacedFile },
      ],
    };

    const worded = mapHoneRecordsFailureToFields({ failure });

    expect(worded).toEqual([
      "records-refused",
      expect.stringMatching(
        /^hone-records\/debt\/claimed-type\.json document-refused records\.0\.file\b.*\b7\b.*, version\b.*; "hone-records\/debt\/claimed type\.json" not-a-records-file$/u,
      ),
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
      expect.stringMatching(
        /^hone-records\/acme\/debt\/console-output\.json unknown-rule-set acme: .*\bhone\.config\.json\b/u,
      ),
    ]);
  });
});
