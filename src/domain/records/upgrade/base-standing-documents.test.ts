import { describe, expect, it } from "vitest";

import { createRuleContent } from "../../language-layer/rule-content.ts";
import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { ConsumerSelectionFile } from "../../settings/selection/selection-file.ts";
import {
  createBaseEntryStanding,
  mapStandingsToHeldDocuments,
  mapStandingsToUnmappedEntries,
} from "./base-standing-documents.ts";

const NO_CONTENT = { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] };

const IMPORT_BOUNDARIES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-19"),
  clause: clauseIdOf("import-boundaries"),
};

const OUTSIDE_IMPORT: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "outside-import-past-a-boundary",
  title: "Outside import past a boundary",
  seen: "A package imported outside its adapter.",
  mayIndicate: [],
  breachUsuallySits: "in the importing file",
  recipes: [],
  correctUses: [
    {
      situation: "the adapter for that outside party",
      kind: {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "authorised-location",
      },
      binding: "check-file-and-outside-party",
    },
  ],
};

const IMPORT_OR_REQUIRE: Check = {
  name: "import-or-require",
  symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
  page: "outside-import-past-a-boundary/import-or-require.md",
  clause: IMPORT_BOUNDARIES,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: ["outside-party"],
};

const IMPORT_ENTRY = { kind: "authorised-location", clause: "CD-19#import-boundaries" };

const LOOPS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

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

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const LOOPS_ENTRY = { kind: "authorised-location", clause: "CD-15#loops" };

const BASE_SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: [[IMPORT_BOUNDARIES, { state: "run", mechanism: "walker" }]],
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
};

describe("createBaseEntryStanding", () => {
  it("holds an authorised location of a base with no version 1 settings as its record for node modules alone", () => {
    const standing = createBaseEntryStanding({
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: { clause: IMPORT_BOUNDARIES, file: repoPathOf("src/ids.ts") },
        entry: IMPORT_ENTRY,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-19#import-boundaries", [IMPORT_OR_REQUIRE]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [OUTSIDE_IMPORT] } },
        ],
      }),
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
              carried: IMPORT_ENTRY,
            },
          ],
        },
      ],
    });
  });

  it("holds an authorised location as a record for each package the base's selection confined, then one for node modules", () => {
    const standing = createBaseEntryStanding({
      selection: {
        presence: "present-in-base",
        selection: {
          ...BASE_SELECTION,
          clauseSettings: [[IMPORT_BOUNDARIES, { confinedPackages: ["uuid"] }]],
        },
      },
      input: {
        kind: "authorised-location",
        record: { clause: IMPORT_BOUNDARIES, file: repoPathOf("src/ids.ts") },
        entry: IMPORT_ENTRY,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-19#import-boundaries", [IMPORT_OR_REQUIRE]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [OUTSIDE_IMPORT] } },
        ],
      }),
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
              outsideParty: "uuid",
              carried: IMPORT_ENTRY,
            },
            {
              answers: "outside-import-past-a-boundary#import-or-require",
              file: "src/ids.ts",
              outsideParty: "node:",
              carried: IMPORT_ENTRY,
            },
          ],
        },
      ],
    });
  });

  it("keeps an entry whose records all need a party as not held at a base whose confinedPackages is not a list of names", () => {
    const standing = createBaseEntryStanding({
      selection: {
        presence: "present-in-base",
        selection: {
          ...BASE_SELECTION,
          clauseSettings: [[IMPORT_BOUNDARIES, { confinedPackages: ["uuid", 3] }]],
        },
      },
      input: {
        kind: "authorised-location",
        record: { clause: IMPORT_BOUNDARIES, file: repoPathOf("src/ids.ts") },
        entry: IMPORT_ENTRY,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-19#import-boundaries", [IMPORT_OR_REQUIRE]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [OUTSIDE_IMPORT] } },
        ],
      }),
    });

    expect(standing).toEqual({ standing: "not-held-at-base", entry: IMPORT_ENTRY });
  });

  it("holds no record that needs a party at a base whose disciplines.json is unreadable, keeping the records that need none", () => {
    const standing = createBaseEntryStanding({
      selection: { presence: "unreadable-in-base" },
      input: {
        kind: "authorised-location",
        record: { clause: LOOPS, file: repoPathOf("src/a.ts") },
        entry: LOOPS_ENTRY,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-15#loops", [LOOP_KEYWORD_LOOPS]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [LOOP_KEYWORD] } },
        ],
      }),
    });

    expect(standing).toEqual({
      standing: "held-without-parties-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/loop-keyword.json",
          version: 2,
          records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY }],
        },
      ],
    });
  });

  it("holds an authorised location when the base's selection holds a clause the head removed", () => {
    const removed = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-99"),
      clause: clauseIdOf("removed"),
    };

    const standing = createBaseEntryStanding({
      selection: {
        presence: "present-in-base",
        selection: {
          ...BASE_SELECTION,
          clauses: [
            [LOOPS, { state: "run", mechanism: "walker" }],
            [removed, { state: "run", mechanism: "walker" }],
          ],
        },
      },
      input: {
        kind: "authorised-location",
        record: { clause: LOOPS, file: repoPathOf("src/a.ts") },
        entry: LOOPS_ENTRY,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["CD-15#loops", [LOOP_KEYWORD_LOOPS]]]),
      content: createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [LOOP_KEYWORD] } },
        ],
      }),
    });

    expect(standing).toEqual({
      standing: "held-at-base",
      documents: [
        {
          file: "hone-records/authorised-locations/loop-keyword.json",
          version: 2,
          records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: LOOPS_ENTRY }],
        },
      ],
    });
  });

  it("holds an authorised location on a team rule set's check as its record in the team's records folder", () => {
    const ui = { name: ruleSetNameOf("ui") };
    const clientScripts = {
      ruleSet: ui,
      discipline: disciplineIdOf("UI-15"),
      clause: clauseIdOf("client-scripts"),
    };
    const inlineScript: Symptom = {
      ruleSet: ui,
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
      symptom: { ruleSet: ui, name: "inline-script" },
      page: "inline-script/script-tags.md",
      clause: clientScripts,
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const entry = {
      kind: "authorised-location",
      clause: "ui/UI-15#client-scripts",
      file: "src/page.ts",
    };

    const standing = createBaseEntryStanding({
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: { clause: clientScripts, file: repoPathOf("src/page.ts") },
        entry,
        answer: { reach: "whole-clause" },
      },
      clauseChecks: new Map([["ui/UI-15#client-scripts", [scriptTags]]]),
      content: createRuleContent({
        catalogues: [{ ruleSet: ui, catalogue: { ...NO_CONTENT, symptoms: [inlineScript] } }],
      }),
    });

    expect(standing).toEqual({
      standing: "held-at-base",
      documents: [
        {
          file: "hone-records/ui/authorised-locations/inline-script.json",
          version: 2,
          records: [{ answers: "inline-script#script-tags", file: "src/page.ts", carried: entry }],
        },
      ],
    });
  });

  it("holds nothing for an entry on a rule set not in effect for the run, keeping it only as its entry", () => {
    const entry = { kind: "authorised-location", clause: "gone/GONE-1#old", file: "src/a.ts" };

    const standing = createBaseEntryStanding({
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: {
            ruleSet: { name: ruleSetNameOf("gone") },
            discipline: disciplineIdOf("GONE-1"),
            clause: clauseIdOf("old"),
          },
          file: repoPathOf("src/a.ts"),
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
    const standing = createBaseEntryStanding({
      selection: { presence: "absent-from-base" },
      input: {
        kind: "authorised-location",
        record: {
          clause: {
            ruleSet: TOOL_RULE_SET,
            discipline: disciplineIdOf("CD-15"),
            clause: clauseIdOf("loops"),
          },
          file: repoPathOf("src/a.ts"),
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

describe("mapStandingsToHeldDocuments", () => {
  it("files the records of each held entry, with or without parties, under their file in the order held, leaving out what is not held at base", () => {
    const loops = { kind: "authorised-location", clause: "CD-15#loops", file: "src/a.ts" };
    const later = { kind: "authorised-location", clause: "CD-15#loops", file: "src/b.ts" };
    const rebinding = { kind: "authorised-location", clause: "CD-27#test-body-logic" };

    const documents = mapStandingsToHeldDocuments({
      standings: [
        {
          standing: "held-at-base",
          documents: [
            {
              file: repoPathOf("hone-records/authorised-locations/rebinding.json"),
              version: 2,
              records: [{ answers: "rebinding#test-body", file: "src/a.ts", carried: rebinding }],
            },
            {
              file: repoPathOf("hone-records/authorised-locations/loop-keyword.json"),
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
              file: repoPathOf("hone-records/authorised-locations/loop-keyword.json"),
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
              file: repoPathOf("hone-records/authorised-locations/loop-keyword.json"),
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
