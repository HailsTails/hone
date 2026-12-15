import { assert, describe, expect, it } from "vitest";

import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  RecordInput,
  WrittenRecord,
} from "../../../domain/records/upgrade/records-mapping.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { reachBeyondEntriesOf } from "./written-reach.ts";

const AUDIT = "walker" as const;

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const DEBT: WrittenRecord = {
  answers: "loop-keyword#loops",
  file: "src/a.ts",
  note: "legacy loop",
};

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const createSettingsFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: request.loops };
  const loopKeywordTestBody: Check = { ...LOOP_KEYWORD_TEST_BODY, clause: request.testBody };
  const rebindingTestBody: Check = { ...REBINDING_TEST_BODY, clause: request.testBody };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      { clause: request.loops, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
      {
        clause: request.testBody,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: LOOP_KEYWORD },
            { form: "a-let", symptom: REBINDING },
          ],
        },
      },
      { clause: request.layering, sight: { kind: "one-symptom", symptom: REBINDING } },
    ],
    checks: [loopKeywordLoops, loopKeywordTestBody, rebindingTestBody],
    namedBans: [],
  };

  const content = createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: settingsCatalogue }],
  });

  return { settingsCatalogue, loopKeywordLoops, content };
};

const createEntryInputs = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly file: RepoPath;
  readonly loopKeywordLoops: Check;
}) => {
  const carveOutInput: RecordInput = {
    kind: "file-carve-out",
    record: {
      kind: "file-carve-out",
      clause: request.loops,
      mechanism: AUDIT,
      file: request.file,
      reason: "legacy loop",
    },
    entry: { kind: "file-carve-out" },
    answer: { credit: "findings", checks: [request.loopKeywordLoops] },
  };

  const authorisedInput: RecordInput = {
    kind: "authorised-location",
    record: { clause: request.testBody, file: request.file },
    entry: { kind: "authorised-location" },
    answer: { reach: "whole-clause" },
  };

  const bothInputs: readonly RecordInput[] = [carveOutInput, authorisedInput];

  return { carveOutInput, bothInputs };
};

describe("reachBeyondEntriesOf", () => {
  it("finds no record beyond the entries when each sits at a check of one entry's clause and file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [
        DEBT,
        {
          answers: "rebinding#test-body",
          file: "src/a.ts",
          carried: { kind: "authorised-location" },
        },
      ],
      inputs: inputs.bothInputs,
    });

    expect(reachBeyondEntries).toEqual([]);
  });

  it("names a whole-symptom record, which reaches every check of the symptom", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [{ answers: "loop-keyword", file: "src/a.ts", note: "x" }],
      inputs: inputs.bothInputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword", file: "src/a.ts" }]);
  });

  it("names a record at a file no entry holds", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [{ ...DEBT, file: "src/b.ts" }],
      inputs: inputs.bothInputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/b.ts" }]);
  });

  it("names a record at a check of a clause no entry holds at that file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [{ answers: "rebinding#test-body", file: "src/a.ts", note: "x" }],
      inputs: [inputs.carveOutInput],
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "rebinding#test-body", file: "src/a.ts" }]);
  });

  it("names a record at a check the catalogue does not hold", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [{ answers: "loop-keyword#unknown", file: "src/a.ts", note: "x" }],
      inputs: inputs.bothInputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#unknown", file: "src/a.ts" }]);
  });

  it("holds a record within a team's entry when Hone holds a check of the same address on another clause", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const inputs = createEntryInputs({
      loops,
      testBody,
      file: file.value,
      loopKeywordLoops: fixtures.loopKeywordLoops,
    });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const acmeLoopsClause = { ...loops, ruleSet: acme };
    const acmeLoopKeyword: Symptom = { ...LOOP_KEYWORD, ruleSet: acme };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: fixtures.settingsCatalogue },
        {
          ruleSet: acme,
          catalogue: {
            ...fixtures.settingsCatalogue,
            symptoms: [acmeLoopKeyword],
            checks: [{ ...LOOP_KEYWORD_LOOPS, symptom: acmeLoopKeyword, clause: acmeLoopsClause }],
          },
        },
      ],
    });
    const acmeInput: RecordInput = {
      ...inputs.carveOutInput,
      record: { ...inputs.carveOutInput.record, clause: acmeLoopsClause },
    };

    const beyond = reachBeyondEntriesOf({ content, written: [DEBT], inputs: [acmeInput] });

    expect(beyond).toEqual([]);
  });

  it("names every record when no entry was held", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBody, layering });

    const reachBeyondEntries = reachBeyondEntriesOf({
      content: fixtures.content,
      written: [DEBT],
      inputs: [],
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/a.ts" }]);
  });
});
