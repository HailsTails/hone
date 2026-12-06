import { assert, describe, expect, it } from "vitest";

import { createRuleContent } from "../../language-layer/rule-content.ts";
import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import { everyOk } from "../../settings/every-ok.ts";
import {
  createBaseEntryStanding,
  mapMappingToBaseEntryStanding,
  mapStandingsToHeldDocuments,
  mapStandingsToUnmappedEntries,
} from "./base-standing-documents.ts";

const RECORDS_FOLDER = "hone-records";

const NO_CONTENT = { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] };

const UI = { name: ruleSetNameOf("ui") };

const CLIENT_SCRIPTS = {
  ruleSet: UI,
  discipline: disciplineIdOf("UI-15"),
  clause: clauseIdOf("client-scripts"),
};

const INLINE_SCRIPT: Symptom = {
  ruleSet: UI,
  name: "inline-script",
  title: "Inline script",
  seen: "A script written into the page.",
  mayIndicate: [],
  breachUsuallySits: "in the page",
  recipes: [],
  correctUses: [],
};

const SCRIPT_TAGS: Check = {
  name: "script-tags",
  symptom: { ruleSet: UI, name: "inline-script" },
  page: "inline-script/script-tags.md",
  clause: CLIENT_SCRIPTS,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

describe("createBaseEntryStanding", () => {
  it("holds no record that needs a party at a base whose disciplines.json is unreadable, keeping the records that need none", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const loops = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-15"),
      clause: clauseIdOf("loops"),
    };
    const loopKeyword: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "loop-keyword",
      title: "Loop keyword",
      seen: "`for` or `while`.",
      mayIndicate: [],
      breachUsuallySits: "in the unit",
      recipes: [],
      correctUses: [],
    };
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      clause: loops,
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
        record: { clause: loops, file: aFile.value },
        entry,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-15#loops", [loopKeywordLoops]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [loopKeyword] } },
        ],
      }),
    });

    expect(standing).toEqual({
      standing: "held-without-parties-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/loop-keyword.json",
          version: 2,
          records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
        },
      ],
    });
  });

  it("holds an authorised location on a team rule set's check as its record in the team's folder under the records folder it is handed", () => {
    const paths = everyOk({
      entries: ["config/records", "src/page.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, pageFile] = paths.value;

    const entry = {
      kind: "authorised-location",
      clause: "ui/UI-15#client-scripts",
      file: "src/page.ts",
    };

    const standing = createBaseEntryStanding({
      recordsFolder,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: { clause: CLIENT_SCRIPTS, file: pageFile },
        entry,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["ui/UI-15#client-scripts", [SCRIPT_TAGS]]]),
      content: createRuleContent({
        catalogues: [{ ruleSet: UI, catalogue: { ...NO_CONTENT, symptoms: [INLINE_SCRIPT] } }],
      }),
    });

    expect(standing).toEqual({
      standing: "held-at-base",
      documents: [
        {
          file: "config/records/ui/authorised-locations/inline-script.json",
          version: 2,
          records: [{ answers: "inline-script#script-tags", file: "src/page.ts", carried: entry }],
        },
      ],
    });
  });

  it("holds nothing for an entry on a rule set not in effect for the run, keeping it only as its entry", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "gone/GONE-1#old", file: "src/a.ts" };

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: {
            ruleSet: { name: ruleSetNameOf("gone") },
            discipline: disciplineIdOf("GONE-1"),
            clause: clauseIdOf("old"),
          },
          file: aFile.value,
        },
        entry,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map(),
      content: createRuleContent({ catalogues: [] }),
    });

    expect(standing).toEqual({ standing: "not-held-at-base", entry });
  });

  it("keeps an authorised location the records mapping refuses as not held, naming its entry", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const standing = createBaseEntryStanding({
      recordsFolder: recordsFolder.value,
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-15"),
            clause: clauseIdOf("loops"),
          },
          file: aFile.value,
        },
        entry: { kind: "authorised-location", clause: "CD-15#loops" },
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map(),
      content: createRuleContent({ catalogues: [] }),
    });

    expect(standing).toEqual({
      standing: "not-held-at-base",
      entry: { kind: "authorised-location", clause: "CD-15#loops" },
    });
  });
});

describe("mapMappingToBaseEntryStanding", () => {
  it("keeps an entry the mapping refuses as not held, naming the entry", () => {
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const standing = mapMappingToBaseEntryStanding({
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
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-19#import-boundaries" };

    const standing = mapMappingToBaseEntryStanding({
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
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: "src/ids.ts",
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
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-15#loops" };

    const standing = mapMappingToBaseEntryStanding({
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
                  answers: "loop-keyword#loops",
                  file: "src/a.ts",
                  outsideParty: "uuid",
                  carried: entry,
                },
                { answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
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
          records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
        },
      ],
    });
  });

  it("keeps an entry whose records all need a party as not held when the base's confinement is unreadable", () => {
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");

    const entry = { kind: "authorised-location", clause: "CD-19#import-boundaries" };

    const standing = mapMappingToBaseEntryStanding({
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
                  answers: "outside-import-past-a-boundary#import-or-require",
                  file: "src/ids.ts",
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
    const rebindingFile = createRepoPath("hone-records/authorised-locations/rebinding.json");
    assert(rebindingFile.outcome === "ok");
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");

    const loops = { kind: "authorised-location", clause: "CD-15#loops", file: "src/a.ts" };
    const later = { kind: "authorised-location", clause: "CD-15#loops", file: "src/b.ts" };
    const rebinding = { kind: "authorised-location", clause: "CD-27#test-body-logic" };

    const documents = mapStandingsToHeldDocuments({
      standings: [
        {
          standing: "held-at-base",
          documents: [
            {
              file: rebindingFile.value,
              version: 2,
              records: [{ answers: "rebinding#test-body", file: "src/a.ts", carried: rebinding }],
            },
            {
              file: loopKeywordFile.value,
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: loops }],
            },
          ],
        },
        { standing: "not-held-at-base", entry: { kind: "authorised-location" } },
        {
          standing: "held-without-parties-at-base",
          documents: [
            {
              file: loopKeywordFile.value,
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/b.ts", carried: later }],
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
          { answers: "loop-keyword#loops", file: "src/a.ts", carried: loops },
          { answers: "loop-keyword#loops", file: "src/b.ts", carried: later },
        ],
      },
      {
        file: "hone-records/authorised-locations/rebinding.json",
        version: 2,
        records: [{ answers: "rebinding#test-body", file: "src/a.ts", carried: rebinding }],
      },
    ]);
  });
});

describe("mapStandingsToUnmappedEntries", () => {
  it("gives the entry of each standing not held at base, in the order held, and nothing of the held ones", () => {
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
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: loops }],
            },
          ],
        },
        { standing: "not-held-at-base", entry: gone },
      ],
    });

    expect(entries).toEqual([unknown, gone]);
  });
});
