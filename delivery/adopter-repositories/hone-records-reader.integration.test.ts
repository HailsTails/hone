import { afterAll, assert, describe, expect, it } from "vitest";

import {
  readHoneRecords,
  readRecordsAtBase,
} from "../../src/application/records/read-hone-records.ts";
import { createToolRuleSetInEffect } from "../../src/domain/language-layer/rule-sets-in-effect.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { readShippedCatalogue } from "../../src/infrastructure/content-files/symptom-catalogues/shipped-catalogue.ts";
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

const commands = createDefaultCommandRunPort();

const directory = createDefaultDirectoryPort({});

const fileText = createDefaultFileTextPort({});

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const BASE_JUDGED = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "artefacts", "hone-records-reader-base-judged"] }),
);

const AUTHORISED_IMPORTS = "hone-records/authorised-locations/outside-import-past-a-boundary.json";

const GIT_INIT = ["init", "-q", BASE_JUDGED];

const GIT_ADD = ["--git-dir", `${BASE_JUDGED}/.git`, "--work-tree", BASE_JUDGED, "add", "-A"];

const GIT_COMMIT = [
  "--git-dir",
  `${BASE_JUDGED}/.git`,
  "--work-tree",
  BASE_JUDGED,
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

const OK = { outcome: "ok", value: null };

const WRITTEN = { outcome: "ok", value: undefined };

const EXITED = { outcome: "exited", exitCode: 0, output: "" };

const RECORDS_FOLDER_TEXT = "hone-records";

const createSource = (input: { readonly recordsFolder: RepoPath }) =>
  createRecordsFolder({
    fileText,
    directory,
    git: createDefaultGitPort(),
    gitTree: createDefaultGitTreePort(),
    path,
    repoRoot: BASE_JUDGED,
    recordsFolder: input.recordsFolder,
  });

const BASE_TEXT =
  '{"version":2,"records":[{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/clock-source.ts","outsideParty":"date-fns","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/clock-source.ts","reason":"date-fns stays at the clock source.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0004-dates.md"}}}]}';

const CLOCK_ENTRY = {
  kind: "authorised-location",
  clause: "CD-19#import-boundaries",
  file: "src/adapters/clock-source.ts",
  reason: "date-fns stays at the clock source.",
  provenance: { kind: "existing-authorisation", source: "docs/decisions/0004-dates.md" },
};

const CLOCK_PLACED = {
  place: { file: AUTHORISED_IMPORTS, index: 0 },
  record: {
    kind: "authorised-location",
    file: "src/adapters/clock-source.ts",
    symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
    reach: {
      reaches: "one-check",
      check: {
        name: "import-or-require",
        symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
      },
    },
    holding: {
      held: "carried",
      binding: { "outside-party": { kind: "package", dependency: "date-fns" } },
      entry: CLOCK_ENTRY,
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    },
  },
};

afterAll(() => {
  scratch.removeTree({ path: BASE_JUDGED });
});

describe("Hone's records over a real hone-records folder with a real git base", () => {
  it("holds the carried record the base revision holds", () => {
    const shipped = readShippedCatalogue({ fileText, directory, path, installRoot: INSTALL_ROOT });
    assert(shipped.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER_TEXT);
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const source = createSource({ recordsFolder: recordsFolder.value });
    const made = [
      scratch.removeTree({ path: BASE_JUDGED }),
      scratch.makeDirectory({ path: `${BASE_JUDGED}/hone-records/authorised-locations` }),
      commands.run({ command: "git", arguments: GIT_INIT, directory: INSTALL_ROOT }),
      fileText.write({ path: `${BASE_JUDGED}/${AUTHORISED_IMPORTS}`, text: BASE_TEXT }),
      commands.run({ command: "git", arguments: GIT_ADD, directory: BASE_JUDGED }),
      commands.run({ command: "git", arguments: GIT_COMMIT, directory: BASE_JUDGED }),
    ];
    const head = createDefaultGitCommitPort().readCommit({
      repoRoot: BASE_JUDGED,
      revision: "HEAD",
    });
    assert(head.outcome === "ok", "git reads HEAD as a commit");

    const reading = readHoneRecords({
      recordsReader: createRecordsReader({
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
      }),
      source,
      readAtBase: () => readRecordsAtBase({ source, recordsAt: head.value }),
      content: createToolRuleSetInEffect({ tool: shipped.value.catalogue }),
    });

    expect(made).toEqual([OK, OK, EXITED, WRITTEN, EXITED, EXITED]);
    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [CLOCK_PLACED],
        refused: [],
        notes: [],
        base: { measured: "yes", placements: [CLOCK_PLACED] },
      },
    });
  });

  it("refuses the carried record reworded since the base revision", () => {
    const shipped = readShippedCatalogue({ fileText, directory, path, installRoot: INSTALL_ROOT });
    assert(shipped.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER_TEXT);
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const source = createSource({ recordsFolder: recordsFolder.value });
    const reworded =
      '{"version":2,"records":[{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/clock-source.ts","outsideParty":"date-fns","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/clock-source.ts","reason":"Reworded since the base.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0004-dates.md"}}}]}';
    const made = [
      scratch.removeTree({ path: BASE_JUDGED }),
      scratch.makeDirectory({ path: `${BASE_JUDGED}/hone-records/authorised-locations` }),
      commands.run({ command: "git", arguments: GIT_INIT, directory: INSTALL_ROOT }),
      fileText.write({ path: `${BASE_JUDGED}/${AUTHORISED_IMPORTS}`, text: BASE_TEXT }),
      commands.run({ command: "git", arguments: GIT_ADD, directory: BASE_JUDGED }),
      commands.run({ command: "git", arguments: GIT_COMMIT, directory: BASE_JUDGED }),
      fileText.write({ path: `${BASE_JUDGED}/${AUTHORISED_IMPORTS}`, text: reworded }),
    ];
    const head = createDefaultGitCommitPort().readCommit({
      repoRoot: BASE_JUDGED,
      revision: "HEAD",
    });
    assert(head.outcome === "ok", "git reads HEAD as a commit");

    const reading = readHoneRecords({
      recordsReader: createRecordsReader({
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
      }),
      source,
      readAtBase: () => readRecordsAtBase({ source, recordsAt: head.value }),
      content: createToolRuleSetInEffect({ tool: shipped.value.catalogue }),
    });

    expect(made).toEqual([OK, OK, EXITED, WRITTEN, EXITED, EXITED, WRITTEN]);
    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [
          {
            place: CLOCK_PLACED.place,
            refusals: [{ kind: "carried-changed-since-base" }],
            written: {
              ...CLOCK_PLACED.record,
              holding: {
                ...CLOCK_PLACED.record.holding,
                entry: { ...CLOCK_ENTRY, reason: "Reworded since the base." },
                standing: { judgement: "unjudged", cause: "base-not-measured" },
              },
            },
            stated: expect.any(Object),
          },
        ],
        notes: [],
        base: { measured: "yes", placements: [CLOCK_PLACED] },
      },
    });
  });
});
