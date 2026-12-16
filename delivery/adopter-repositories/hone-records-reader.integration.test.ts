import { afterAll, assert, beforeAll, describe, expect, it } from "vitest";

import {
  readHoneRecords,
  readRecordsAtBase,
} from "../../src/application/records/read-hone-records.ts";
import { createRuleContent } from "../../src/domain/language-layer/rule-content.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/clause-address.ts";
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

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const BASE_JUDGED = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "artefacts", "hone-records-reader-base-judged"] }),
);

afterAll(() => {
  scratch.removeTree({ path: BASE_JUDGED });
});

describe("Hone's records over a real hone-records folder with a real git base", () => {
  const directory = createDefaultDirectoryPort({});

  const AUTHORISED_IMPORTS =
    "hone-records/authorised-locations/outside-import-past-a-boundary.json";

  const SYMPTOM = { ruleSet: "hone", name: "outside-import-past-a-boundary" };

  const REACH = { reaches: "one-check", check: { name: "import-or-require", symptom: SYMPTOM } };

  const IDS_ENTRY = {
    kind: "authorised-location",
    clause: "CD-19#import-boundaries",
    file: "src/adapters/ids.ts",
    reason: "uuid stays at the ids adapter.",
    provenance: { kind: "existing-authorisation", source: "docs/decisions/0003-ids.md" },
  };

  const CLOCK_ENTRY = {
    kind: "authorised-location",
    clause: "CD-19#import-boundaries",
    file: "src/adapters/clock-source.ts",
    reason: "date-fns stays at the clock source.",
    provenance: { kind: "existing-authorisation", source: "docs/decisions/0004-dates.md" },
  };

  const BASE_IDS = {
    place: { file: AUTHORISED_IMPORTS, index: 0 },
    record: {
      kind: "authorised-location",
      file: "src/adapters/ids.ts",
      symptom: SYMPTOM,
      reach: REACH,
      holding: {
        held: "carried",
        binding: { "outside-party": { kind: "package", dependency: "uuid" } },
        entry: IDS_ENTRY,
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "established" },
      },
    },
  };

  const BASE_CLOCK = {
    place: { file: AUTHORISED_IMPORTS, index: 1 },
    record: {
      kind: "authorised-location",
      file: "src/adapters/clock-source.ts",
      symptom: SYMPTOM,
      reach: REACH,
      holding: {
        held: "carried",
        binding: { "outside-party": { kind: "package", dependency: "date-fns" } },
        entry: CLOCK_ENTRY,
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "established" },
      },
    },
  };

  const BASE_TEXT =
    '{"version":2,"records":[{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/ids.ts","outsideParty":"uuid","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/ids.ts","reason":"uuid stays at the ids adapter.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0003-ids.md"}}},{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/clock-source.ts","outsideParty":"date-fns","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/clock-source.ts","reason":"date-fns stays at the clock source.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0004-dates.md"}}}]}';

  const WORKING_TEXT =
    '{"version":2,"records":[{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/ids.ts","outsideParty":"uuid","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/ids.ts","reason":"uuid stays at the ids adapter.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0003-ids.md"}}},{"answers":"outside-import-past-a-boundary#import-or-require","file":"src/adapters/clock-source.ts","outsideParty":"date-fns","carried":{"kind":"authorised-location","clause":"CD-19#import-boundaries","file":"src/adapters/clock-source.ts","reason":"Reworded since the base.","provenance":{"kind":"existing-authorisation","source":"docs/decisions/0004-dates.md"}}}]}';

  beforeAll(() => {
    const commands = createDefaultCommandRunPort();
    const gitCommit = ["-c", "user.name=hone-records", "-c", "user.email=hone-records@invalid"];
    scratch.removeTree({ path: BASE_JUDGED });
    scratch.makeDirectory({ path: `${BASE_JUDGED}/hone-records/authorised-locations` });
    commands.run({ command: "git", arguments: ["init", "-q"], directory: BASE_JUDGED });
    fileText.write({ path: `${BASE_JUDGED}/${AUTHORISED_IMPORTS}`, text: BASE_TEXT });
    commands.run({ command: "git", arguments: ["add", "-A"], directory: BASE_JUDGED });
    commands.run({
      command: "git",
      arguments: [...gitCommit, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base"],
      directory: BASE_JUDGED,
    });
    fileText.write({ path: `${BASE_JUDGED}/${AUTHORISED_IMPORTS}`, text: WORKING_TEXT });
  });

  afterAll(() => {
    scratch.removeTree({ path: BASE_JUDGED });
  });
  it("holds the carried record the base revision holds and refuses the one reworded since", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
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
      repoRoot: BASE_JUDGED,
      recordsFolder: recordsFolder.value,
    });
    const head = createDefaultGitCommitPort().readCommit({
      repoRoot: BASE_JUDGED,
      revision: "HEAD",
    });
    assert(head.outcome === "ok", "git reads HEAD as a commit");

    const reading = readHoneRecords({
      recordsReader: createRecordsReader({ recordsFolder: recordsFolder.value }),
      source,
      readAtBase: () => readRecordsAtBase({ source, recordsAt: head.value }),
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: holding.value.catalogue }],
      }),
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [BASE_IDS],
        refused: [
          {
            place: BASE_CLOCK.place,
            refusals: [{ kind: "carried-changed-since-base" }],
            written: {
              ...BASE_CLOCK.record,
              holding: {
                ...BASE_CLOCK.record.holding,
                entry: { ...CLOCK_ENTRY, reason: "Reworded since the base." },
                standing: { judgement: "unjudged", cause: "base-not-measured" },
              },
            },
          },
        ],
        notes: [],
        base: { measured: "yes", placements: [BASE_IDS, BASE_CLOCK] },
      },
    });
  });
});
