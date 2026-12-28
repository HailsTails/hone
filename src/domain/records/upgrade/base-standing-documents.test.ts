import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { areRepoPaths } from "../../repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import { createClauseIndex } from "../../rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../rule-set/upgrade/create-clause-address.ts";
import {
  createBaseEntryStanding,
  createBaseStandingRecords,
  mapMappedRecordsToBaseEntryStanding,
  mapStandingsToHeldDocuments,
  mapStandingsToUnmappedEntries,
} from "./base-standing-documents.ts";

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

describe("createBaseEntryStanding", () => {
  it("holds no record that needs a party at a base whose disciplines.json is unreadable, keeping the records that need none", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "unreadable-in-base" },
      input: {
        kind: "authorised-location",
        record: { clause: loops.value, file: aFile.value },
        entry,
        answer: { reach: "whole-clause" },
      },
      versionOne: {
        clauseChecks: createClauseIndex({
          entries: [[loops.value, [{ ...loopKeywordLoops, heldSymptom: LOOP_KEYWORD }]]],
        }),
      },
    });

    expect(standing).toEqual({
      standing: "held-without-parties-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/loop-keyword.json",
          version: 2,
          records: [
            { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
          ],
        },
      ],
    });
  });

  it("holds an authorised location on a team rule set's check as its record in the team's folder under the records folder it is handed", () => {
    const recordsFolder = createRepoPath("config/records");
    const pageFile = createRepoPath("page.ts");
    assert(recordsFolder.outcome === "ok");
    assert(pageFile.outcome === "ok");
    const clientScripts = createClauseAddress("ui/UI-15#client-scripts");
    assert(clientScripts.outcome === "ok");
    const inlineScript: Symptom = {
      ruleSet: clientScripts.value.ruleSet,
      name: "inline-script",
      title: "Inline script",
      seen: "A script written into the page.",
      mayIndicate: [],
      breachUsuallySits: "in the page",
      recipes: [],
      correctUses: [],
    };
    const scriptTags: Check = {
      name: "script-tags",
      symptom: { ruleSet: clientScripts.value.ruleSet, name: "inline-script" },
      page: "inline-script/script-tags.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const held = { kind: "authorised-location", clause: "ui/UI-15#client-scripts" };

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: { clause: clientScripts.value, file: pageFile.value },
        entry: held,
        answer: { reach: "whole-clause" },
      },
      versionOne: {
        clauseChecks: createClauseIndex({
          entries: [[clientScripts.value, [{ ...scriptTags, heldSymptom: inlineScript }]]],
        }),
      },
    });

    expect(standing).toEqual({
      standing: "held-at-base",
      documents: [
        {
          file: "config/records/ui/authorised-locations/inline-script.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "inline-script#script-tags",
              file: "page.ts",
              carried: held,
            },
          ],
        },
      ],
    });
  });

  it("holds nothing for an entry on a rule set not in effect for the run, keeping it only as its entry", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const goneOldText = "gone/GONE-1#old";
    const goneOld = createClauseAddress(goneOldText);
    assert(goneOld.outcome === "ok");
    const entry = { kind: "authorised-location", clause: goneOldText, file: "src/a.ts" };

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: goneOld.value,
          file: aFile.value,
        },
        entry,
        answer: { reach: "whole-clause" },
      },
      versionOne: { clauseChecks: createClauseIndex({ entries: [] }) },
    });

    expect(standing).toEqual({ standing: "not-held-at-base", entry });
  });

  it("keeps an authorised location the records mapping refuses as not held, naming its entry", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: loops.value,
          file: aFile.value,
        },
        entry: { kind: "authorised-location", clause: "CD-15#loops" },
        answer: { reach: "whole-clause" },
      },
      versionOne: { clauseChecks: createClauseIndex({ entries: [] }) },
    });

    expect(standing).toEqual({
      standing: "not-held-at-base",
      entry: { kind: "authorised-location", clause: "CD-15#loops" },
    });
  });
});

describe("mapMappedRecordsToBaseEntryStanding", () => {
  it("keeps an entry the mapping refuses as not held, naming the entry", () => {
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const standing = mapMappedRecordsToBaseEntryStanding({
      confined: "listed",
      mapped: {
        outcome: "failed",
        error: [{ kind: "clause-without-check", clause: "CD-15#loops" }],
      },
      entry,
    });

    expect(standing).toEqual({ standing: "not-held-at-base", entry });
  });

  it("holds every mapped document when the base's confinement is listed", () => {
    const idsFile = createRepoPath("src/ids.ts");
    assert(idsFile.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-19#import-boundaries" };

    const standing = mapMappedRecordsToBaseEntryStanding({
      confined: "listed",
      mapped: {
        outcome: "ok",
        value: {
          documents: [
            {
              file: outsideImportPastABoundaryFile.value,
              version: 2,
              records: [
                {
                  kind: "carried",
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: idsFile.value,
                  outsideParty: "node:",
                  carried: entry,
                },
              ],
            },
          ],
          lines: [],
        },
      },
      entry,
    });

    expect(standing).toEqual({
      standing: "held-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "outside-import-past-a-boundary#import-or-require",
              file: "src/ids.ts",
              outsideParty: "node:",
              carried: entry,
            },
          ],
        },
      ],
    });
  });

  it("holds only the records that need no party when the base's confinement is unreadable", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const standing = mapMappedRecordsToBaseEntryStanding({
      confined: "unreadable",
      mapped: {
        outcome: "ok",
        value: {
          documents: [
            {
              file: loopKeywordFile.value,
              version: 2,
              records: [
                {
                  kind: "carried",
                  answers: "loop-keyword#loops",
                  file: aFile.value,
                  outsideParty: "uuid",
                  carried: entry,
                },
                {
                  kind: "carried",
                  answers: "loop-keyword#loops",
                  file: aFile.value,
                  carried: entry,
                },
              ],
            },
          ],
          lines: [],
        },
      },
      entry,
    });

    expect(standing).toEqual({
      standing: "held-without-parties-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/loop-keyword.json",
          version: 2,
          records: [
            { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
          ],
        },
      ],
    });
  });

  it("keeps an entry whose records all need a party as not held when the base's confinement is unreadable", () => {
    const idsFile = createRepoPath("src/ids.ts");
    assert(idsFile.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-19#import-boundaries" };

    const standing = mapMappedRecordsToBaseEntryStanding({
      confined: "unreadable",
      mapped: {
        outcome: "ok",
        value: {
          documents: [
            {
              file: outsideImportPastABoundaryFile.value,
              version: 2,
              records: [
                {
                  kind: "carried",
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: idsFile.value,
                  outsideParty: "node:",
                  carried: entry,
                },
              ],
            },
          ],
          lines: [],
        },
      },
      entry,
    });

    expect(standing).toEqual({ standing: "not-held-at-base", entry });
  });
});

describe("mapStandingsToHeldDocuments", () => {
  it("files the records of each held entry, with or without parties, under their file in the order held, leaving out what is not held at base", () => {
    const paths = {
      aFile: "src/a.ts",
      bFile: "src/b.ts",
      rebindingFile: "hone-records/authorised-locations/rebinding.json",
      loopKeywordFile: "hone-records/authorised-locations/loop-keyword.json",
    };
    assert(areRepoPaths(paths));
    const { aFile, bFile, rebindingFile, loopKeywordFile } = paths;
    const loops = { kind: "authorised-location", clause: "CD-15#loops", file: "src/a.ts" };
    const later = { kind: "authorised-location", clause: "CD-15#loops", file: "src/b.ts" };
    const rebinding = { kind: "authorised-location", clause: "CD-27#test-body-logic" };

    const documents = mapStandingsToHeldDocuments({
      standings: [
        {
          standing: "held-at-base",
          documents: [
            {
              file: rebindingFile,
              version: 2,
              records: [
                {
                  kind: "carried",
                  answers: "rebinding#test-body",
                  file: aFile,
                  carried: rebinding,
                },
              ],
            },
            {
              file: loopKeywordFile,
              version: 2,
              records: [
                { kind: "carried", answers: "loop-keyword#loops", file: aFile, carried: loops },
              ],
            },
          ],
        },
        {
          standing: "not-held-at-base",
          entry: { kind: "authorised-location", clause: "CD-15#loops" },
        },
        {
          standing: "held-without-parties-at-base",
          documents: [
            {
              file: loopKeywordFile,
              version: 2,
              records: [
                { kind: "carried", answers: "loop-keyword#loops", file: bFile, carried: later },
              ],
            },
          ],
        },
      ],
    });

    expect(documents).toEqual([
      {
        file: "hone-records/authorised-locations/loop-keyword.json",
        version: 2,
        records: [
          { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: loops },
          { kind: "carried", answers: "loop-keyword#loops", file: "src/b.ts", carried: later },
        ],
      },
      {
        file: "hone-records/authorised-locations/rebinding.json",
        version: 2,
        records: [
          { kind: "carried", answers: "rebinding#test-body", file: "src/a.ts", carried: rebinding },
        ],
      },
    ]);
  });
});

describe("mapStandingsToUnmappedEntries", () => {
  it("gives the entry of each standing not held at base, in the order held, and nothing of the held ones", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");

    const loops = { kind: "authorised-location", clause: "CD-15#loops", file: "src/a.ts" };
    const unknown = { kind: "authorised-location", clause: "CD-99#unknown", file: "src/a.ts" };
    const gone = { kind: "authorised-location", clause: "gone/GONE-1#old", file: "src/b.ts" };

    const entries = mapStandingsToUnmappedEntries({
      standings: [
        { standing: "not-held-at-base", entry: unknown },
        {
          standing: "held-at-base",
          documents: [
            {
              file: loopKeywordFile.value,
              version: 2,
              records: [
                {
                  kind: "carried",
                  answers: "loop-keyword#loops",
                  file: aFile.value,
                  carried: loops,
                },
              ],
            },
          ],
        },
        { standing: "not-held-at-base", entry: gone },
      ],
    });

    expect(entries).toEqual([unknown, gone]);
  });
});

describe("createBaseStandingRecords", () => {
  it("writes the documents of the entries held at base, leaving a file the base holds to the base", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const debtRebindingFile = createRepoPath("config/records/debt/rebinding.json");
    assert(debtRebindingFile.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const records = createBaseStandingRecords({
      recordsFolder: recordsFolder.value,
      heldAtBase: new Set([debtRebindingFile.value]),
      selection: { presence: "unreadable-in-base" },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: loops.value, file: aFile.value },
          entry,
          answer: { reach: "whole-clause" },
        },
      ],
      unreadable: [],
      carveOuts: [],
      versionOne: {
        clauseChecks: createClauseIndex({
          entries: [[loops.value, [{ ...loopKeywordLoops, heldSymptom: LOOP_KEYWORD }]]],
        }),
      },
    });

    expect(records.documents).toEqual([
      {
        file: "config/records/authorised-locations/loop-keyword.json",
        version: 2,
        records: [
          { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
        ],
      },
    ]);
  });

  it("writes a carried carve-out as a debt record at each check of its clause", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const entry = { kind: "file-carve-out", clause: "CD-15#loops", file: "src/a.ts" };

    const records = createBaseStandingRecords({
      recordsFolder: recordsFolder.value,
      heldAtBase: new Set(),
      selection: { presence: "absent-from-base" },
      inputs: [],
      unreadable: [],
      carveOuts: [{ carveOut: "read", clause: loops.value, file: aFile.value, entry }],
      versionOne: {
        clauseChecks: createClauseIndex({
          entries: [[loops.value, [{ ...loopKeywordLoops, heldSymptom: LOOP_KEYWORD }]]],
        }),
      },
    });

    expect(records).toEqual({
      documents: [
        {
          file: "config/records/debt/loop-keyword.json",
          version: 2,
          records: [
            { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("writes no document for a debt file the base already holds", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const debtLoopKeywordFile = createRepoPath("config/records/debt/loop-keyword.json");
    assert(debtLoopKeywordFile.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };

    const records = createBaseStandingRecords({
      recordsFolder: recordsFolder.value,
      heldAtBase: new Set([debtLoopKeywordFile.value]),
      selection: { presence: "absent-from-base" },
      inputs: [],
      unreadable: [],
      carveOuts: [
        {
          carveOut: "read",
          clause: loops.value,
          file: aFile.value,
          entry: { kind: "file-carve-out" },
        },
      ],
      versionOne: {
        clauseChecks: createClauseIndex({
          entries: [[loops.value, [{ ...loopKeywordLoops, heldSymptom: LOOP_KEYWORD }]]],
        }),
      },
    });

    expect(records.documents).toEqual([]);
  });

  it("keeps as unmapped the unreadable entries, then the entries not held at base, then the carve-outs that map to no debt", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const notHeld = { kind: "authorised-location", clause: "CD-15#loops" };

    const records = createBaseStandingRecords<unknown>({
      recordsFolder: recordsFolder.value,
      heldAtBase: new Set(),
      selection: { presence: "absent-from-base" },
      inputs: [
        {
          kind: "authorised-location",
          record: {
            clause: loops.value,
            file: aFile.value,
          },
          entry: notHeld,
          answer: { reach: "whole-clause" },
        },
      ],
      unreadable: ["unreadable"],
      carveOuts: [{ carveOut: "unreadable", entry: { kind: "file-carve-out" } }],
      versionOne: { clauseChecks: createClauseIndex({ entries: [] }) },
    });

    expect(records).toEqual({
      documents: [],
      unmapped: ["unreadable", notHeld, { kind: "file-carve-out" }],
    });
  });
});
