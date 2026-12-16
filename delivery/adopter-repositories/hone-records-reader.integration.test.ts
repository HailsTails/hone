import { afterAll, assert, describe, expect, it } from "vitest";

import {
  readHoneRecords,
  readRecordsAtBase,
} from "../../src/application/records/read-hone-records.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { readBoundCatalogue } from "../../src/infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import {
  createDefaultGitCommitPort,
  createDefaultGitPort,
  createDefaultGitTreePort,
} from "../../src/infrastructure/git/git-port.ts";
import { createRecordsFolder } from "../../src/infrastructure/hone-records-folder/folder-layout/records-folder.ts";
import { createRecordsReader } from "../../src/infrastructure/hone-records-folder/reading/records-reading.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultCommandRunPort } from "../install-proof/command-run-port.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const path = createDefaultPathPort({});

const scratch = createDefaultScratchFilesPort();

const fileText = createDefaultFileTextPort({});

const commands = createDefaultCommandRunPort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const BASE_JUDGED = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "artefacts", "hone-records-reader-base-judged"] }),
);

const AUTHORISED_IMPORTS = "hone-records/authorised-locations/outside-import-past-a-boundary.json";

const GIT_COMMIT = [
  "-c",
  "user.name=hone-records",
  "-c",
  "user.email=hone-records@invalid",
  "-c",
  "commit.gpgsign=false",
  "commit",
  "-q",
  "-m",
  "base",
];

const BASE_TEXT = `{
  "version": 2,
  "records": [
    {
      "answers": "outside-import-past-a-boundary#import-or-require",
      "file": "src/adapters/ids.ts",
      "outsideParty": "uuid",
      "carried": {
        "kind": "authorised-location",
        "clause": "CD-19#import-boundaries",
        "file": "src/adapters/ids.ts",
        "reason": "uuid stays at the ids adapter.",
        "provenance": {
          "kind": "existing-authorisation",
          "source": "docs/decisions/0003-ids.md"
        }
      }
    },
    {
      "answers": "outside-import-past-a-boundary#import-or-require",
      "file": "src/adapters/clock-source.ts",
      "outsideParty": "date-fns",
      "carried": {
        "kind": "authorised-location",
        "clause": "CD-19#import-boundaries",
        "file": "src/adapters/clock-source.ts",
        "reason": "date-fns stays at the clock source.",
        "provenance": {
          "kind": "existing-authorisation",
          "source": "docs/decisions/0004-dates.md"
        }
      }
    }
  ]
}
`;

const WORKING_TEXT = `{
  "version": 2,
  "records": [
    {
      "answers": "outside-import-past-a-boundary#import-or-require",
      "file": "src/adapters/ids.ts",
      "outsideParty": "uuid",
      "carried": {
        "kind": "authorised-location",
        "clause": "CD-19#import-boundaries",
        "file": "src/adapters/ids.ts",
        "reason": "uuid stays at the ids adapter.",
        "provenance": {
          "kind": "existing-authorisation",
          "source": "docs/decisions/0003-ids.md"
        }
      }
    },
    {
      "answers": "outside-import-past-a-boundary#import-or-require",
      "file": "src/adapters/clock-source.ts",
      "outsideParty": "date-fns",
      "carried": {
        "kind": "authorised-location",
        "clause": "CD-19#import-boundaries",
        "file": "src/adapters/clock-source.ts",
        "reason": "Reworded since the base.",
        "provenance": {
          "kind": "existing-authorisation",
          "source": "docs/decisions/0004-dates.md"
        }
      }
    }
  ]
}
`;

const SYMPTOM = { ruleSet: "hone", name: "outside-import-past-a-boundary" };

const REACH = {
  reaches: "one-check",
  check: { name: "import-or-require", symptom: SYMPTOM },
};

const LACKS = ["case", "owes", "whyChain"];

const IDS_RECORD = {
  kind: "authorised-location",
  symptom: SYMPTOM,
  reach: REACH,
  file: "src/adapters/ids.ts",
  holding: {
    held: "carried",
    binding: { "outside-party": { kind: "package", dependency: "uuid" } },
    entry: {
      kind: "authorised-location",
      clause: "CD-19#import-boundaries",
      file: "src/adapters/ids.ts",
      reason: "uuid stays at the ids adapter.",
      provenance: { kind: "existing-authorisation", source: "docs/decisions/0003-ids.md" },
    },
    lacks: LACKS,
    standing: { judgement: "established" },
  },
};

const CLOCK_RECORD = {
  kind: "authorised-location",
  symptom: SYMPTOM,
  reach: REACH,
  file: "src/adapters/clock-source.ts",
  holding: {
    held: "carried",
    binding: { "outside-party": { kind: "package", dependency: "date-fns" } },
    entry: {
      kind: "authorised-location",
      clause: "CD-19#import-boundaries",
      file: "src/adapters/clock-source.ts",
      reason: "date-fns stays at the clock source.",
      provenance: { kind: "existing-authorisation", source: "docs/decisions/0004-dates.md" },
    },
    lacks: LACKS,
    standing: { judgement: "established" },
  },
};

const IDS_PLACEMENT = { place: { file: AUTHORISED_IMPORTS, index: 0 }, record: IDS_RECORD };

const CLOCK_PLACEMENT = { place: { file: AUTHORISED_IMPORTS, index: 1 }, record: CLOCK_RECORD };

const REWORDED_CLOCK_RECORD = {
  ...CLOCK_RECORD,
  holding: {
    ...CLOCK_RECORD.holding,
    entry: { ...CLOCK_RECORD.holding.entry, reason: "Reworded since the base." },
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
};

afterAll(() => {
  scratch.removeTree({ path: BASE_JUDGED });
});

describe("Hone's records over a real hone-records folder with a real git base", () => {
  it.each<{ part: "records" | "refused" | "notes" | "base"; expected: unknown }>([
    { part: "records", expected: [IDS_PLACEMENT] },
    {
      part: "refused",
      expected: [
        {
          place: CLOCK_PLACEMENT.place,
          refusals: [{ kind: "carried-changed-since-base" }],
          written: REWORDED_CLOCK_RECORD,
        },
      ],
    },
    { part: "notes", expected: [] },
    { part: "base", expected: { measured: "yes", placements: [IDS_PLACEMENT, CLOCK_PLACEMENT] } },
  ])("reads the $part of the judged records", ({ part, expected }) => {
    const directory = createDefaultDirectoryPort({});
    const repo = BASE_JUDGED;
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const recordsFile = `${repo}/${AUTHORISED_IMPORTS}`;
    scratch.removeTree({ path: repo });
    scratch.makeDirectory({ path: `${repo}/hone-records/authorised-locations` });
    commands.run({ command: "git", arguments: ["init", "-q"], directory: repo });
    fileText.write({ path: recordsFile, text: BASE_TEXT });
    commands.run({ command: "git", arguments: ["add", "-A"], directory: repo });
    commands.run({ command: "git", arguments: GIT_COMMIT, directory: repo });
    fileText.write({ path: recordsFile, text: WORKING_TEXT });
    const holding = readBoundCatalogue({
      ruleSet: "hone",
      inheritedRecordKinds: [],
      directory,
      fileText,
      path,
      ruleSetRoot: INSTALL_ROOT,
      installRoot: INSTALL_ROOT,
    });
    assert(holding.outcome === "ok", "the shipped symptom catalogue reads");
    assert(holding.value.held === "catalogue", "the shipped symptom catalogue is present");
    const source = createRecordsFolder({
      fileText,
      directory,
      git: createDefaultGitPort(),
      gitTree: createDefaultGitTreePort(),
      path,
      repoRoot: repo,
      recordsFolder: recordsFolder.value,
    });
    const head = createDefaultGitCommitPort().readCommit({ repoRoot: repo, revision: "HEAD" });
    assert(head.outcome === "ok", "git reads HEAD as a commit");

    const records = readHoneRecords({
      recordsReader: createRecordsReader({ recordsFolder: recordsFolder.value }),
      source,
      readAtBase: () => readRecordsAtBase({ source, recordsAt: head.value }),
      catalogue: holding.value.catalogue,
    });
    assert(records.outcome === "ok", "the records read");

    expect(records.value[part]).toEqual(expected);
  });

  it("makes the base commit, then rewords the working copy since it", () => {
    const repo = BASE_JUDGED;
    const recordsFile = `${repo}/${AUTHORISED_IMPORTS}`;

    const madeFiles = [
      scratch.removeTree({ path: repo }),
      scratch.makeDirectory({ path: `${repo}/hone-records/authorised-locations` }),
      commands.run({ command: "git", arguments: ["init", "-q"], directory: repo }),
      fileText.write({ path: recordsFile, text: BASE_TEXT }),
      commands.run({ command: "git", arguments: ["add", "-A"], directory: repo }),
      commands.run({ command: "git", arguments: GIT_COMMIT, directory: repo }),
      fileText.write({ path: recordsFile, text: WORKING_TEXT }),
    ];

    expect(madeFiles).toEqual([
      { outcome: "ok", value: null },
      { outcome: "ok", value: null },
      { outcome: "exited", exitCode: 0, output: "" },
      { outcome: "ok" },
      { outcome: "exited", exitCode: 0, output: "" },
      { outcome: "exited", exitCode: 0, output: "" },
      { outcome: "ok" },
    ]);
  });
});
