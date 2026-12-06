import { assert, describe, expect, it } from "vitest";

import type { CheckFinding, NamedGovernedRun } from "../../finding/governance.ts";
import { createCheckEngines, type SymptomUnheld } from "../../language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Recipe,
  RecordKind,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { Result } from "../../result.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import type { BoundCheckException, CheckMeasurement } from "../../runner/check-observations.ts";
import type {
  AuthorisedLocation,
  Debt,
  PlacedRecord,
  StatedDebt,
  SymptomReach,
  Deviation,
  DependencyRecord,
} from "../hone-records/hone-record.ts";
import type { RunMeasurement } from "../measurement/measured-at.ts";
import type { WhyChain } from "../why-chain.ts";
import {
  type Answering,
  answerCountedFindings,
  answerFindings,
  filterFindingsForDebtComparison,
  type StaleReason,
  type StaleRecord,
  type UnjudgedRecord,
} from "./answering.ts";
import { createFindingCounts } from "./finding-counts.ts";

const CAUSAL_WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const AUDIT = "walker" as const;

const ESLINT = "eslint" as const;

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const ADAPTER_PER_OUTSIDE_PARTY: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "adapter-per-outside-party",
  title: "Adapter per outside party",
  standing: "accepted",
  reason: { text: "One adapter holds each outside party.", standing: "accepted" },
};

const AUTHORED_CLASS: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "authored-class-or-this" };

const LOOP_KEYWORD: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };

const OUTSIDE_IMPORT: SymptomAddress = {
  ruleSet: TOOL_RULE_SET,
  name: "outside-import-past-a-boundary",
};

const NO_CLASS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-14"),
  clause: clauseIdOf("no-class-syntax"),
};

const NO_THIS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-14"),
  clause: clauseIdOf("no-this"),
};

const NO_FOR_OF = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("no-for-of"),
};

const IMPORT_BOUNDARIES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-19"),
  clause: clauseIdOf("import-boundaries"),
};

const checkOf = (request: {
  readonly name: string;
  readonly symptom: SymptomAddress;
  readonly page: string;
  readonly clause: Check["clause"];
}): Check => ({
  ...request,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
});

const CLASS_SYNTAX = checkOf({
  name: "class-syntax",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-syntax.md",
  clause: NO_CLASS,
});

const THIS_KEYWORD = checkOf({
  name: "this-keyword",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/this-keyword.md",
  clause: NO_THIS,
});

const IMPORT_OR_REQUIRE: Check = {
  ...checkOf({
    name: "import-or-require",
    symptom: OUTSIDE_IMPORT,
    page: "outside-import-past-a-boundary/import-or-require.md",
    clause: IMPORT_BOUNDARIES,
  }),
  findingSpecifics: ["outside-party"],
};

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const OUTSIDE_IMPORT_SYMPTOM: Symptom = {
  ...OUTSIDE_IMPORT,
  title: "Outside import past a boundary",
  seen: "A package imported outside its adapter.",
  mayIndicate: [],
  breachUsuallySits: "in the importing file",
  recipes: [],
  correctUses: [
    { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["outside-party"] },
  ],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [ADAPTER_PER_OUTSIDE_PARTY],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [OUTSIDE_IMPORT_SYMPTOM],
  clauses: [
    { clause: NO_CLASS, sight: { kind: "one-symptom", symptom: AUTHORED_CLASS } },
    { clause: NO_THIS, sight: { kind: "one-symptom", symptom: AUTHORED_CLASS } },
    { clause: NO_FOR_OF, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
    { clause: IMPORT_BOUNDARIES, sight: { kind: "one-symptom", symptom: OUTSIDE_IMPORT } },
  ],
  checks: [
    CLASS_SYNTAX,
    THIS_KEYWORD,
    checkOf({
      name: "for-of",
      symptom: LOOP_KEYWORD,
      page: "loop-keyword/for-of.md",
      clause: NO_FOR_OF,
    }),
    IMPORT_OR_REQUIRE,
  ],
  namedBans: [{ outsideDependency: "lodash" }],
};

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const IDS_ADAPTER = "src/adapters/ids/make-id.ts";

const PACKAGE_JSON = "package.json";

const DEBT_FILE = "hone-records/debt/authored-class-or-this.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/authored-class-or-this.json";

const IMPORT_LOCATIONS_FILE =
  "hone-records/authorised-locations/outside-import-past-a-boundary.json";

const DEVIATIONS_FILE = "hone-records/deviations/adapter-per-outside-party.json";

const DEPENDENCIES_FILE = "hone-records/dependency-records.json";

const NO_CLASS_IN_A = {
  ruleSet: TOOL_RULE_SET,
  check: "authored-class-or-this#class-syntax",
  anchor: { line: 3, column: 5 },
  snippet: "class A {}",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const NO_CLASS_IN_B = {
  ruleSet: TOOL_RULE_SET,
  check: "authored-class-or-this#class-syntax",
  anchor: { line: 8, column: 1 },
  snippet: "class B {}",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const NO_THIS_IN_A = {
  ruleSet: TOOL_RULE_SET,
  check: "authored-class-or-this#this-keyword",
  anchor: { line: 4, column: 7 },
  snippet: "this.total",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const NO_CLASS_IN_A_BY_ESLINT = { ...NO_CLASS_IN_A, mechanism: ESLINT } satisfies Omit<
  CheckFinding,
  "file"
>;

const FOR_OF_IN_A = {
  ruleSet: TOOL_RULE_SET,
  check: "loop-keyword#for-of",
  anchor: { line: 9, column: 2 },
  snippet: "a loop over the orders",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const UNCATALOGUED_IN_A = {
  ruleSet: TOOL_RULE_SET,
  check: "unknown-symptom#nowhere",
  anchor: { line: 1, column: 0 },
  snippet: "nowhere",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const UUID_IMPORT_IN_IDS = {
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#import-or-require",
  anchor: { line: 1, column: 0 },
  snippet: "banned third-party import: uuid — use its recorded wrapping boundary",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const LODASH_IMPORT_IN_A = {
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#import-or-require",
  anchor: { line: 1, column: 0 },
  snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
  mechanism: AUDIT,
} satisfies Omit<CheckFinding, "file">;

const CLASS_DEBT_IN_A = {
  kind: "debt",
  symptom: AUTHORED_CLASS,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const DEBT_ON_CLASS_IN_B = { ...CLASS_DEBT_IN_A } satisfies Omit<Debt, "file">;

const DEBT_ON_CLASS_SYNTAX_IN_A = {
  ...CLASS_DEBT_IN_A,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
} satisfies Omit<Debt, "file">;

const CLASS_LOCATION_IN_A = {
  kind: "authorised-location",
  symptom: AUTHORED_CLASS,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const CARRIED_CLASS_IN_A = {
  ...CLASS_LOCATION_IN_A,
  holding: {
    binding: {},
    held: "carried",
    entry: { reason: "The parser's class is wrapped here." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const ESTABLISHED_CLASS_IN_A = {
  ...CLASS_LOCATION_IN_A,
  holding: {
    binding: {},
    held: "carried",
    entry: { reason: "The parser's class is wrapped here." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "established" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const LOCATED_CLASS_SYNTAX_IN_A = {
  ...CLASS_LOCATION_IN_A,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
} satisfies Omit<AuthorisedLocation, "file">;

const LOCATED_THIS_KEYWORD_IN_A = {
  ...CLASS_LOCATION_IN_A,
  reach: { reaches: "one-check", check: THIS_KEYWORD },
} satisfies Omit<AuthorisedLocation, "file">;

const LOCATED_UNKNOWN_CHECK_IN_A = {
  ...CLASS_LOCATION_IN_A,
  reach: { reaches: "unknown-check", check: "class-keyword" },
} satisfies Omit<AuthorisedLocation, "file">;

const DEBT_ON_IMPORTS_IN_IDS = {
  kind: "debt",
  symptom: OUTSIDE_IMPORT,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const LOCATED_UUID_IN_IDS = {
  kind: "authorised-location",
  symptom: OUTSIDE_IMPORT,
  reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
  holding: {
    binding: { "outside-party": { kind: "package", dependency: "uuid" } },
    held: "carried",
    entry: { reason: "uuid stays here." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "established" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const STATED_UUID_LOCATION = {
  kind: "authorised-location",
  symptom: OUTSIDE_IMPORT,
  reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
  holding: {
    binding: { "outside-party": { kind: "package", dependency: "uuid" } },
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const CLASS_SYNTAX_DEBT = {
  kind: "debt",
  symptom: AUTHORED_CLASS,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file" | "findings">;

const IMPORT_DEBT = {
  kind: "debt",
  symptom: OUTSIDE_IMPORT,
  reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const ADAPTER_DEVIATION_IN_A = {
  kind: "deviation",
  recipe: ADAPTER_PER_OUTSIDE_PARTY,
  reasonFails: "The import is used once, in a script.",
  evidence: "src/a.ts:1.",
  ruleHolds: "Nothing past the script sees it.",
} satisfies Omit<Deviation, "file">;

const ZOD_DEPENDENCY = {
  kind: "dependency-record",
  dependency: "zod",
  nativeWay: "hand-written parsing",
  whyNotEnough: "Each adapter would repeat its checks.",
} satisfies DependencyRecord;

const NOTHING_TOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const UNMEASURED: TouchedSet = { measured: "no", base: { state: "not-given" } };

const ELSEWHERE: TouchedSet = { measured: "elsewhere" };

const DISABLE_IN_A = {
  ruleSet: "hone",
  kind: "inline-disable",
  check: "authored-class-or-this#class-syntax",
  line: 4,
  text: "// eslint-disable-next-line",
  reach: "one-check",
} satisfies Omit<Extract<BoundCheckException, { kind: "inline-disable" }>, "file">;

const SCRIPT_RULE_OFF = {
  ruleSet: "hone",
  kind: "command-line-option",
  check: "authored-class-or-this#class-syntax",
  script: "lint",
  option: "--rule no-class:off",
  cause: { kind: "weakens-run" },
} satisfies Omit<Extract<BoundCheckException, { kind: "command-line-option" }>, "location">;

const inlineRun = (request: {
  readonly nativeExceptions: readonly BoundCheckException[];
}): NamedGovernedRun => ({
  mechanism: AUDIT,
  nativeExceptions: request.nativeExceptions,
  coverableKinds: ["inline-disable", "command-line-option"],
  nestedConfigurations: [],
  unprojectedFolders: [],
});

const staleFor = (request: {
  readonly placed: PlacedRecord;
  readonly reason: StaleReason;
}): StaleRecord => request;

const creditedNothing = (placed: PlacedRecord): StaleRecord =>
  staleFor({ placed, reason: "credited-nothing" });

const NOTHING_ANSWERED = {
  judged: "touched-debt",
  unmeasured: [],
  findings: [],
  answered: [],
  held: [],
  stale: [],
  lacking: [],
  unjudged: [],
  forfeited: [],
  paid: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
};

describe("answerFindings with no records", () => {
  it("keeps every finding and lists nothing else", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      },
    });
  });
});

describe("answerFindings, symptom not held", () => {
  it("fails naming the symptom when the content does not hold a finding's symptom", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: { ...createCheckEngines({ catalogues: [CATALOGUE] }), symptoms: new Map() },
      records: [],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "authored-class-or-this" },
      },
    });
  });
});

describe("answerFindings, answer", () => {
  it("answers a finding whose symptom and file the debt at its debt file names, and leaves it out of findings", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const finding = { ...NO_CLASS_IN_A, file: fileA.value };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [finding],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding, by: [debtOnClassInA] }],
        unjudged: [],
        debtFindingCounts: createFindingCounts({ findings: [finding] }),
      },
    });
  });

  it("answers a finding whose symptom and file the authorised location at its authorised locations file names, and leaves it out of findings", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const finding = { ...NO_CLASS_IN_A, file: fileA.value };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassInA],
      findings: [finding],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding, by: [locatedClassInA] }],
        unjudged: [],
        debtFindingCounts: createFindingCounts({ findings: [] }),
      },
    });
  });

  it("answers a finding whose symptom and file the carried authorised location at its authorised locations file names, and leaves it out of findings", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const carriedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 1 },
      record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
    };
    const finding = { ...NO_CLASS_IN_A, file: fileA.value };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [carriedClassInA],
      findings: [finding],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding, by: [carriedClassInA] }],
        unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
        debtFindingCounts: createFindingCounts({ findings: [finding] }),
      },
    });
  });

  it("answers by a deviation from a recipe of the finding's symptom at its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA: PlacedRecord = {
      place: { file: deviationsFile.value, index: 0 },
      record: { ...ADAPTER_DEVIATION_IN_A, file: fileA.value },
    };

    const uuidInA: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: fileA.value,
      specifics: { "outside-party": "uuid" },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [adapterDeviationInA],
      findings: [uuidInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: uuidInA, by: [adapterDeviationInA] }],
      },
    });
  });

  it("does not answer a finding raised by a banned import by a deviation, and lists the deviation as stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA: PlacedRecord = {
      place: { file: deviationsFile.value, index: 0 },
      record: { ...ADAPTER_DEVIATION_IN_A, file: fileA.value },
    };

    const lodashSubpath: CheckFinding = {
      ...LODASH_IMPORT_IN_A,
      file: fileA.value,
      specifics: { "outside-party": "lodash/fp" },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["loop-keyword", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [adapterDeviationInA],
      findings: [lodashSubpath],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "outside-import-past-a-boundary#import-or-require", file: fileA.value },
          ],
        }),
        findings: [lodashSubpath],
        stale: [creditedNothing(adapterDeviationInA)],
      },
    });
  });

  it("does not answer an import finding whose outside party is not reported by a deviation, since it may be a named ban", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA: PlacedRecord = {
      place: { file: deviationsFile.value, index: 0 },
      record: { ...ADAPTER_DEVIATION_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["loop-keyword", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [adapterDeviationInA],
      findings: [{ ...LODASH_IMPORT_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "outside-import-past-a-boundary#import-or-require", file: fileA.value },
          ],
        }),
        findings: [{ ...LODASH_IMPORT_IN_A, file: fileA.value }],
        stale: [creditedNothing(adapterDeviationInA)],
      },
    });
  });

  it("answers by an authorised location bound to an outside party an import of that party, by its subpath too", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");

    const uuidSubpath: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      specifics: { "outside-party": "uuid/v4" },
    };
    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "uuid" } },
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [uuidLocationInIds],
      findings: [uuidSubpath],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: uuidSubpath, by: [uuidLocationInIds] }],
      },
    });
  });

  it("does not answer by an authorised location bound to an outside party an import of another party in its file, and lists it stale", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");

    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "uuid" } },
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
    };
    const lodashInIds: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
      specifics: { "outside-party": "lodash" },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [uuidLocationInIds],
      findings: [lodashInIds],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
          ],
        }),
        findings: [lodashInIds],
        stale: [creditedNothing(uuidLocationInIds)],
      },
    });
  });

  it("credits every record that holds the finding, in the records' order", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const locatedUuidInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 0 },
      record: { ...LOCATED_UUID_IN_IDS, file: idsAdapter.value },
    };

    const uuidImport: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      specifics: { "outside-party": "uuid" },
    };
    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "uuid" } },
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [locatedUuidInIds, uuidLocationInIds],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: uuidImport, by: [locatedUuidInIds, uuidLocationInIds] }],
      },
    });
  });

  it("does not answer by a location that binds none of what the finding reports, and lists what its binding lacks", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");

    const fileWideLocation: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: {},
          held: "carried",
          entry: { reason: "uuid stays here." },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
    };
    const uuidImport: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      specifics: { "outside-party": "uuid" },
    };

    const answering = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [fileWideLocation],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
          ],
        }),
        findings: [uuidImport],
        lacking: [{ placed: fileWideLocation, lacking: ["outside-party"] }],
      },
    });
  });

  it("does not answer a finding in a file the record does not name", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_B, file: fileB.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileB.value }],
        }),
        findings: [{ ...NO_CLASS_IN_B, file: fileB.value }],
        stale: [creditedNothing(debtOnClassInA)],
      },
    });
  });

  it("does not answer a finding of a symptom the record does not name", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["loop-keyword", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [debtOnClassInA],
      findings: [{ ...FOR_OF_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "loop-keyword#for-of", file: fileA.value }],
        }),
        findings: [{ ...FOR_OF_IN_A, file: fileA.value }],
        stale: [creditedNothing(debtOnClassInA)],
      },
    });
  });

  it("does not answer a finding whose check the catalogue names no symptom for", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [{ ...UNCATALOGUED_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "unknown-symptom#nowhere", file: fileA.value }],
        }),
        findings: [{ ...UNCATALOGUED_IN_A, file: fileA.value }],
        stale: [creditedNothing(debtOnClassInA)],
      },
    });
  });
});

describe("answerFindings, forfeit", () => {
  it("forfeits debt whose file was touched, and it answers nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
        forfeited: [debtOnClassInA],
      },
    });
  });

  it("answers by debt whose file was touched when another run assesses forfeiture", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: ELSEWHERE,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [debtOnClassInA] }],
      },
    });
  });

  it("does not forfeit an authorised location whose file was touched", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassInA] }],
      },
    });
  });

  it.each([
    {
      touched: UNMEASURED,
      unmeasured: [{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }],
    },
    { touched: ELSEWHERE, unmeasured: [] },
  ])(
    "forfeits nothing when the touched set is measured $touched.measured, so the debt still answers",
    ({ touched, unmeasured }) => {
      const fileA = createRepoPath(FILE_A);
      assert(fileA.outcome === "ok");
      const debtFile = createRepoPath(DEBT_FILE);
      assert(debtFile.outcome === "ok");
      const debtOnClassInA: PlacedRecord = {
        place: { file: debtFile.value, index: 0 },
        record: { ...CLASS_DEBT_IN_A, file: fileA.value },
      };
      const answered = answerFindings({
        catalogue: CATALOGUE,
        content: {
          ...createCheckEngines({ catalogues: [CATALOGUE] }),
          symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
        },
        records: [debtOnClassInA],
        findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
        touched,
        runs: [],
        measurements: { runs: [], tracked: [], excluded: [] },
      });

      expect(answered).toEqual({
        outcome: "ok",
        value: {
          ...NOTHING_ANSWERED,
          unmeasured,
          answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [debtOnClassInA] }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
          }),
        },
      });
    },
  );
});

describe("answerFindings, a record naming one check", () => {
  it("answers by an authorised location naming one check only that check's findings, and the debt on the whole symptom answers the rest", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassSyntaxInA],
      findings: [
        { ...NO_CLASS_IN_A, file: fileA.value },
        { ...NO_THIS_IN_A, file: fileA.value },
      ],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#this-keyword", file: fileA.value }],
        }),
        answered: [
          { finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassSyntaxInA] },
          { finding: { ...NO_THIS_IN_A, file: fileA.value }, by: [debtOnClassInA] },
        ],
      },
    });
  });

  it("does not answer by either reach when the finding names a check its engine does not measure", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassSyntaxInA, debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A_BY_ESLINT, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        findings: [{ ...NO_CLASS_IN_A_BY_ESLINT, file: fileA.value }],
        stale: [creditedNothing(locatedClassSyntaxInA), creditedNothing(debtOnClassInA)],
      },
    });
  });

  it("lists an inline disable of a check that an authorised location on another check of its symptom does not name", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedThisKeywordInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 4 },
      record: { ...LOCATED_THIS_KEYWORD_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedThisKeywordInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(locatedThisKeywordInA)],
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });
});

describe("answerFindings, paid debt", () => {
  it("lists debt as paid where an authorised location also holds its symptom and file, with the authorised location answering in its place", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassInA, debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassInA] }],
        paid: [{ debt: debtOnClassInA, answeredBy: [locatedClassInA] }],
      },
    });
  });

  it("does not pay debt on a file where nothing is found, and lists it stale beside the authorised location", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(debtOnClassInA), creditedNothing(locatedClassInA)],
      },
    });
  });

  it("does not pay debt whose file holds findings only of another symptom, and lists it stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["loop-keyword", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [debtOnClassInA, locatedClassInA],
      findings: [{ ...FOR_OF_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "loop-keyword#for-of", file: fileA.value }],
        }),
        findings: [{ ...FOR_OF_IN_A, file: fileA.value }],
        stale: [creditedNothing(debtOnClassInA), creditedNothing(locatedClassInA)],
      },
    });
  });

  it("does not pay debt by an authorised location naming a check its symptom does not have, which answers nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedUnknownCheckInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 5 },
      record: { ...LOCATED_UNKNOWN_CHECK_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedUnknownCheckInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [debtOnClassInA] }],
        stale: [creditedNothing(locatedUnknownCheckInA)],
      },
    });
  });

  it("names every record that answers in paid debt's place, in the records' order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const establishedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 2 },
      record: { ...ESTABLISHED_CLASS_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassInA, establishedClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [
          {
            finding: { ...NO_CLASS_IN_A, file: fileA.value },
            by: [locatedClassInA, establishedClassInA],
          },
        ],
        paid: [{ debt: debtOnClassInA, answeredBy: [locatedClassInA, establishedClassInA] }],
      },
    });
  });

  it("does not pay debt that a carried authorised location unjudged at the base also holds, and both answer, the location listed unjudged", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const carriedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 1 },
      record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
    };
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [carriedClassInA, debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [
          {
            finding: { ...NO_CLASS_IN_A, file: fileA.value },
            by: [carriedClassInA, debtOnClassInA],
          },
        ],
        unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
      },
    });
  });

  it("pays debt that a carried authorised location established at the base also holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const establishedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 2 },
      record: { ...ESTABLISHED_CLASS_IN_A, file: fileA.value },
    };
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [establishedClassInA, debtOnClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [establishedClassInA] }],
        paid: [{ debt: debtOnClassInA, answeredBy: [establishedClassInA] }],
      },
    });
  });

  it("pays debt on one check that an authorised location on the whole symptom also holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassSyntaxInA: PlacedRecord = {
      place: { file: debtFile.value, index: 2 },
      record: { ...DEBT_ON_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassSyntaxInA, locatedClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassInA] }],
        paid: [{ debt: debtOnClassSyntaxInA, answeredBy: [locatedClassInA] }],
      },
    });
  });

  it("pays debt on the whole symptom when every finding it held was answered by an authorised location on one check, which holds only part of its reach", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassSyntaxInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [
          { finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassSyntaxInA] },
        ],
        paid: [{ debt: debtOnClassInA, answeredBy: [locatedClassSyntaxInA] }],
      },
    });
  });

  it("pays debt on imports when every import it held was of the outside party an authorised location is bound to", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/debt/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const debtOnImportsInIds: PlacedRecord = {
      place: { file: outsideImportPastABoundaryFile.value, index: 0 },
      record: { ...DEBT_ON_IMPORTS_IN_IDS, file: idsAdapter.value },
    };

    const uuidImport: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      specifics: { "outside-party": "uuid" },
    };
    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "uuid" } },
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [debtOnImportsInIds, uuidLocationInIds],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: uuidImport, by: [uuidLocationInIds] }],
        paid: [{ debt: debtOnImportsInIds, answeredBy: [uuidLocationInIds] }],
      },
    });
  });

  it("names every record that answered in paid debt's place across the findings it held, in the records' order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedThisKeywordInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 4 },
      record: { ...LOCATED_THIS_KEYWORD_IN_A, file: fileA.value },
    };
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedThisKeywordInA, locatedClassSyntaxInA],
      findings: [
        { ...NO_CLASS_IN_A, file: fileA.value },
        { ...NO_THIS_IN_A, file: fileA.value },
      ],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [
          { finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassSyntaxInA] },
          { finding: { ...NO_THIS_IN_A, file: fileA.value }, by: [locatedThisKeywordInA] },
        ],
        paid: [
          {
            debt: debtOnClassInA,
            answeredBy: [locatedThisKeywordInA, locatedClassSyntaxInA],
          },
        ],
      },
    });
  });

  it("does not name a record that answered no finding the debt held among those that paid it", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const locatedThisKeywordInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 4 },
      record: { ...LOCATED_THIS_KEYWORD_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassSyntaxInA, locatedThisKeywordInA],
      findings: [{ ...NO_THIS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [
          { finding: { ...NO_THIS_IN_A, file: fileA.value }, by: [locatedThisKeywordInA] },
        ],
        stale: [creditedNothing(locatedClassSyntaxInA)],
        paid: [{ debt: debtOnClassInA, answeredBy: [locatedThisKeywordInA] }],
      },
    });
  });

  it("answers by the authorised location its own outside party's imports and by the debt every other import", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/debt/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const debtOnImportsInIds: PlacedRecord = {
      place: { file: outsideImportPastABoundaryFile.value, index: 0 },
      record: { ...DEBT_ON_IMPORTS_IN_IDS, file: idsAdapter.value },
    };

    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: { ...STATED_UUID_LOCATION, file: idsAdapter.value },
    };
    const lodashInIds: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      anchor: { line: 2, column: 0 },
      snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
    };
    const uuidImport: CheckFinding = {
      ...UUID_IMPORT_IN_IDS,
      file: idsAdapter.value,
      specifics: { "outside-party": "uuid" },
    };
    const lodashImport: CheckFinding = { ...lodashInIds, specifics: { "outside-party": "lodash" } };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [debtOnImportsInIds, uuidLocationInIds],
      findings: [uuidImport, lodashImport, lodashInIds],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
            { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
          ],
        }),
        answered: [
          { finding: uuidImport, by: [uuidLocationInIds] },
          { finding: lodashImport, by: [debtOnImportsInIds] },
          { finding: lodashInIds, by: [debtOnImportsInIds] },
        ],
      },
    });
  });

  it("does not pay debt that was forfeited, and the authorised location answers", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassInA],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [locatedClassInA] }],
        forfeited: [debtOnClassInA],
      },
    });
  });
});

describe("answerFindings, stale", () => {
  it("lists a record in force that answers no finding", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(locatedClassInA)],
      },
    });
  });

  it("does not list a forfeited record as stale", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        forfeited: [debtOnClassInA],
      },
    });
  });

  it("does not list a dependency record as stale, since no check asks for one yet", () => {
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const zodDependency: PlacedRecord = {
      place: { file: dependenciesFile.value, index: 0 },
      record: ZOD_DEPENDENCY,
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [zodDependency],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({ outcome: "ok", value: NOTHING_ANSWERED });
  });

  it("keeps stale records in the records' order", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtOnClassInB: PlacedRecord = {
      place: { file: debtFile.value, index: 1 },
      record: { ...DEBT_ON_CLASS_IN_B, file: fileB.value },
    };
    const locatedUuidInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 0 },
      record: { ...LOCATED_UUID_IN_IDS, file: idsAdapter.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInB, locatedUuidInIds],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(debtOnClassInB), creditedNothing(locatedUuidInIds)],
      },
    });
  });
});

describe("answerFindings, natives held", () => {
  it("lists as held by debt, not unrecorded, an inline disable that debt on its check's symptom at its file holds, and the debt is not stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        held: [
          {
            exception: { ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT },
            by: [debtOnClassInA],
          },
        ],
      },
    });
  });

  it("lists as held by the record answering in paid debt's place an inline disable that record holds, and that record is not stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA, locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        held: [
          {
            exception: { ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT },
            by: [locatedClassInA],
          },
        ],
        paid: [{ debt: debtOnClassInA, answeredBy: [locatedClassInA] }],
      },
    });
  });

  it("does not list as held a config override that debt on its check's symptom at its file holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [
        {
          mechanism: AUDIT,
          nativeExceptions: [
            {
              ruleSet: "hone",
              kind: "config-override",
              check: "authored-class-or-this#class-syntax",
              file: fileA.value,
            },
          ],
          coverableKinds: ["config-override"],
          nestedConfigurations: [],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answered).toEqual({ outcome: "ok", value: NOTHING_ANSWERED });
  });

  it("lists, attributed to its engine, an inline disable no record holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });

  it("lists an inline disable whose record names another file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtOnClassInB: PlacedRecord = {
      place: { file: debtFile.value, index: 1 },
      record: { ...DEBT_ON_CLASS_IN_B, file: fileB.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInB],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(debtOnClassInB)],
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });

  it("lists a native exception of a kind its run does not make coverable, and the record matching it is stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [
        {
          mechanism: AUDIT,
          nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }],
          coverableKinds: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(debtOnClassInA)],
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });

  it("lists an inline disable that only forfeited debt matches, since forfeited debt no longer holds it", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        forfeited: [debtOnClassInA],
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });

  it("lists an inline disable on an import check in a file whose authorised location is bound to an outside party, since a suppression does not report its outside party", () => {
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");

    const uuidLocationInIds: PlacedRecord = {
      place: { file: importLocationsFile.value, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: OUTSIDE_IMPORT,
        reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
        file: idsAdapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "uuid" } },
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
    };
    const disableInIds: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "outside-import-past-a-boundary#import-or-require",
      file: idsAdapter.value,
      line: 1,
      text: "// eslint-disable-next-line",
      reach: "one-check",
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [uuidLocationInIds],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [disableInIds] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(uuidLocationInIds)],
        unrecorded: [{ ...disableInIds, mechanism: AUDIT }],
      },
    });
  });

  it("lists an inline disable on an import check at a deviation's file, since the import it hides may be a named ban", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA: PlacedRecord = {
      place: { file: deviationsFile.value, index: 0 },
      record: { ...ADAPTER_DEVIATION_IN_A, file: fileA.value },
    };

    const disableInA: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "outside-import-past-a-boundary#import-or-require",
      file: fileA.value,
      line: 1,
      text: "// eslint-disable-next-line",
      reach: "one-check",
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([
          ["authored-class-or-this", { recipes: [] }],
          ["loop-keyword", { recipes: [] }],
          ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
        ]),
      },
      records: [adapterDeviationInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [disableInA] })],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(adapterDeviationInA)],
        unrecorded: [{ ...disableInA, mechanism: AUDIT }],
      },
    });
  });

  it("lists a command-line option even where its run makes the kind coverable, since no record names a file it sits in", () => {
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [
        inlineRun({ nativeExceptions: [{ ...SCRIPT_RULE_OFF, location: packageJson.value }] }),
      ],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unrecorded: [{ ...SCRIPT_RULE_OFF, location: packageJson.value, mechanism: AUDIT }],
      },
    });
  });

  it("lists an inline disable from an engine that runs no check of its clause, though a record on that check's symptom names its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [
        {
          mechanism: ESLINT,
          nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }],
          coverableKinds: ["inline-disable"],
          nestedConfigurations: [],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(debtOnClassInA)],
        unrecorded: [{ ...DISABLE_IN_A, file: fileA.value, mechanism: ESLINT }],
      },
    });
  });

  it("keeps unrecorded native exceptions in the runs' order, then each run's own order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const disableInB: BoundCheckException = { ...DISABLE_IN_A, file: fileB.value };
    const answered = answerFindings({
      catalogue: CATALOGUE,
      content: {
        ...createCheckEngines({ catalogues: [CATALOGUE] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [
        {
          mechanism: ESLINT,
          nativeExceptions: [disableInB],
          coverableKinds: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
        },
        inlineRun({
          nativeExceptions: [
            { ...DISABLE_IN_A, file: fileA.value },
            { ...SCRIPT_RULE_OFF, location: packageJson.value },
          ],
        }),
      ],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unrecorded: [
          { ...disableInB, mechanism: ESLINT },
          { ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT },
          { ...SCRIPT_RULE_OFF, location: packageJson.value, mechanism: AUDIT },
        ],
      },
    });
  });
});

const CLASS_HERITAGE = checkOf({
  name: "class-heritage",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-heritage.md",
  clause: NO_CLASS,
});

const TWO_CHECKS_ON_NO_CLASS: SymptomCatalogue = {
  ...CATALOGUE,
  checks: [...CATALOGUE.checks, CLASS_HERITAGE],
};

const LOCATED_CLASS_HERITAGE_IN_A = {
  ...CLASS_LOCATION_IN_A,
  reach: { reaches: "one-check", check: CLASS_HERITAGE },
} satisfies Omit<AuthorisedLocation, "file">;

const HERITAGE_FINDING_IN_A = {
  ...NO_CLASS_IN_A,
  check: "authored-class-or-this#class-heritage",
} satisfies Omit<CheckFinding, "file">;

const MISNAMED_FINDING_IN_A = {
  ...NO_CLASS_IN_A,
  check: "authored-class-or-this#class-keyword",
} satisfies Omit<CheckFinding, "file">;

const HERITAGE_DISABLE_IN_A = {
  ...DISABLE_IN_A,
  check: "authored-class-or-this#class-heritage",
} satisfies Omit<BoundCheckException, "file">;

describe("answerFindings, a finding or exception that names its check", () => {
  it("answers a finding by the record naming that check and not by the record naming the other check of its symptom", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const locatedClassHeritageInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 6 },
      record: { ...LOCATED_CLASS_HERITAGE_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassSyntaxInA, locatedClassHeritageInA],
      findings: [{ ...HERITAGE_FINDING_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        answered: [
          {
            finding: { ...HERITAGE_FINDING_IN_A, file: fileA.value },
            by: [locatedClassHeritageInA],
          },
        ],
        stale: [creditedNothing(locatedClassSyntaxInA)],
      },
    });
  });

  it("does not answer a finding naming an unregistered check, even by a record on the whole symptom", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };

    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassInA],
      findings: [{ ...MISNAMED_FINDING_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-keyword", file: fileA.value }],
        }),
        findings: [{ ...MISNAMED_FINDING_IN_A, file: fileA.value }],
        stale: [creditedNothing(locatedClassInA)],
      },
    });
  });

  it("does not answer a finding naming a check that its mechanism's engine does not run, by a record naming that check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassHeritageInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 6 },
      record: { ...LOCATED_CLASS_HERITAGE_IN_A, file: fileA.value },
    };

    const heritageByEslint = { ...HERITAGE_FINDING_IN_A, file: fileA.value, mechanism: ESLINT };
    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassHeritageInA],
      findings: [heritageByEslint],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: { runs: [], tracked: [], excluded: [] },
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-heritage", file: fileA.value }],
        }),
        findings: [heritageByEslint],
        stale: [creditedNothing(locatedClassHeritageInA)],
      },
    });
  });

  it("covers an inline disable naming a check by the record naming that check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassHeritageInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 6 },
      record: { ...LOCATED_CLASS_HERITAGE_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassHeritageInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [inlineRun({ nativeExceptions: [{ ...HERITAGE_DISABLE_IN_A, file: fileA.value }] })],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        held: [
          {
            exception: { ...HERITAGE_DISABLE_IN_A, file: fileA.value, mechanism: AUDIT },
            by: [locatedClassHeritageInA],
          },
        ],
      },
    });
  });

  it("lists an inline disable naming a check when only a record naming the other check of its clause exists", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassSyntaxInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [inlineRun({ nativeExceptions: [{ ...HERITAGE_DISABLE_IN_A, file: fileA.value }] })],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(locatedClassSyntaxInA)],
        unrecorded: [{ ...HERITAGE_DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }],
      },
    });
  });

  it("covers an inline disable naming no check by a record naming either check of its clause", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 3 },
      record: { ...LOCATED_CLASS_SYNTAX_IN_A, file: fileA.value },
    };
    const answered = answerFindings({
      catalogue: TWO_CHECKS_ON_NO_CLASS,
      content: {
        ...createCheckEngines({ catalogues: [TWO_CHECKS_ON_NO_CLASS] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [locatedClassSyntaxInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: { runs: [], tracked: [], excluded: [] },
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
    });

    expect(answered).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        held: [
          {
            exception: { ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT },
            by: [locatedClassSyntaxInA],
          },
        ],
      },
    });
  });
});

const CLASS_IN_TYPES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-14"),
  clause: clauseIdOf("no-class-in-types"),
};

const IMPORT_IN_TYPES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-19"),
  clause: clauseIdOf("no-import-in-types"),
};

const ESLINT_ENGINE: Engine = { name: "eslint" };

const MIXED_ENGINES: SymptomCatalogue = {
  ...CATALOGUE,
  checks: [
    ...CATALOGUE.checks,
    {
      name: "class-in-types",
      symptom: AUTHORED_CLASS,
      page: "authored-class-or-this/class-in-types.md",
      clause: CLASS_IN_TYPES,
      engines: [ESLINT_ENGINE],
      forms: [],
      findingSpecifics: [],
    },
    {
      name: "import-in-types",
      symptom: OUTSIDE_IMPORT,
      page: "outside-import-past-a-boundary/import-in-types.md",
      clause: IMPORT_IN_TYPES,
      engines: [ESLINT_ENGINE],
      forms: [],
      findingSpecifics: [],
    },
  ],
};

const staleAmong = (request: {
  readonly record: PlacedRecord;
  readonly measurements: readonly RunMeasurement[];
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
}): Result<Answering, SymptomUnheld> =>
  answerFindings({
    catalogue: MIXED_ENGINES,
    content: {
      ...createCheckEngines({ catalogues: [MIXED_ENGINES] }),
      symptoms: new Map([
        ["authored-class-or-this", { recipes: [] }],
        ["loop-keyword", { recipes: [] }],
        ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
      ]),
    },
    records: [request.record],
    findings: [],
    touched: NOTHING_TOUCHED,
    runs: [],
    measurements: {
      runs: request.measurements,
      tracked: request.tracked,
      excluded: request.excluded,
    },
  });

const walkerMeasured = (request: { readonly file: RepoPath }): RunMeasurement => ({
  mechanism: AUDIT,
  selected: [
    "authored-class-or-this#class-syntax",
    "authored-class-or-this#this-keyword",
    "outside-import-past-a-boundary#import-or-require",
  ],
  measured: [
    { check: "authored-class-or-this#class-syntax", file: request.file },
    { check: "authored-class-or-this#this-keyword", file: request.file },
    { check: "outside-import-past-a-boundary#import-or-require", file: request.file },
  ],
});

const ESLINT_SELECTED_MEASURING_NOTHING: RunMeasurement = {
  mechanism: ESLINT,
  selected: [
    "authored-class-or-this#class-in-types",
    "outside-import-past-a-boundary#import-in-types",
  ],
  measured: [],
};

describe("answerFindings, what the runs measured", () => {
  it("lists a record as stale once every check it reaches was measured at its file and credited nothing", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const eslintMeasured: RunMeasurement = {
      mechanism: ESLINT,
      selected: ["authored-class-or-this#class-in-types"],
      measured: [{ check: "authored-class-or-this#class-in-types", file: fileA.value }],
    };
    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileA.value }), eslintMeasured],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: { ...NOTHING_ANSWERED, stale: [creditedNothing(debtOnClassInA)] },
    });
  });

  it("lists a carried record whose base entry could not be mapped as unjudged and, once its file was measured and it credited nothing, as stale too", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const carriedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 1 },
      record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
    };

    const unmappedAtBase: PlacedRecord = {
      ...carriedClassInA,
      record: {
        ...CLASS_LOCATION_IN_A,
        file: fileA.value,
        holding: {
          binding: {},
          held: "carried",
          entry: { reason: "The parser's class is wrapped here." },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    };
    const eslintMeasured: RunMeasurement = {
      mechanism: ESLINT,
      selected: ["authored-class-or-this#class-in-types"],
      measured: [{ check: "authored-class-or-this#class-in-types", file: fileA.value }],
    };

    const answering = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: unmappedAtBase,
      measurements: [walkerMeasured({ file: fileA.value }), eslintMeasured],
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [creditedNothing(unmappedAtBase)],
        unjudged: [{ placed: unmappedAtBase, cause: "base-entry-unmapped" }],
      },
    });
  });

  it("lists a record as unjudged for its file, not stale, when one check it reaches was measured and another, selected, was not", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: debtOnClassInA, cause: "file-not-measured" }],
      },
    });
  });

  it("lists a record that reaches only a measured check as stale while an engine of another check measured nothing", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassSyntaxInA: PlacedRecord = {
      place: { file: debtFile.value, index: 2 },
      record: { ...DEBT_ON_CLASS_SYNTAX_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: debtOnClassSyntaxInA,
      measurements: [walkerMeasured({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: { ...NOTHING_ANSWERED, stale: [creditedNothing(debtOnClassSyntaxInA)] },
    });
  });

  it("lists a record as unjudged for its file, not stale, when the engine of a check it reaches measured only other files", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassSyntaxInA: PlacedRecord = {
      place: { file: debtFile.value, index: 2 },
      record: { ...DEBT_ON_CLASS_SYNTAX_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: debtOnClassSyntaxInA,
      measurements: [walkerMeasured({ file: fileB.value })],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: debtOnClassSyntaxInA, cause: "file-not-measured" }],
      },
    });
  });

  it("lists a record as stale when no run selected a check it reaches", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };
    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: debtOnClassInA,
      measurements: [],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: { ...NOTHING_ANSWERED, stale: [creditedNothing(debtOnClassInA)] },
    });
  });

  it("lists a record as stale when its file is no longer in the tree, whatever the engines measured, since no run can measure a file that is gone", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileB.value],
      excluded: [],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [staleFor({ placed: debtOnClassInA, reason: "file-gone" })],
      },
    });
  });

  it("lists a record as stale when its file is excluded by the settings, which take it out of what is checked, though it is still in the repository", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileB.value],
      excluded: [fileA.value],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [staleFor({ placed: debtOnClassInA, reason: "file-excluded" })],
      },
    });
  });

  it("lists a record as stale when a folder the settings exclude holds its file", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileB.value],
      excluded: [srcFolder.value],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        stale: [staleFor({ placed: debtOnClassInA, reason: "file-excluded" })],
      },
    });
  });

  it("lists a record as unjudged for its file, not stale, when its file is in the tree and a check it reaches was not measured there", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...CLASS_DEBT_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileA.value],
      excluded: [],
      record: debtOnClassInA,
      measurements: [walkerMeasured({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: debtOnClassInA, cause: "file-not-measured" }],
      },
    });
  });

  it("lists a deviation on an imported-party symptom as unjudged for its file, not stale, when an engine of a check it reaches measured nothing", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA: PlacedRecord = {
      place: { file: deviationsFile.value, index: 0 },
      record: { ...ADAPTER_DEVIATION_IN_A, file: fileA.value },
    };

    const stale = staleAmong({
      tracked: [fileA.value, fileB.value, idsAdapter.value],
      excluded: [],
      record: adapterDeviationInA,
      measurements: [walkerMeasured({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(stale).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: adapterDeviationInA, cause: "file-not-measured" }],
      },
    });
  });
});

it("retains touched debt and totals each check across the changed files when a finding comparison judges it", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const debtFile = createRepoPath(DEBT_FILE);
  assert(debtFile.outcome === "ok");
  const debtOnClassInA: PlacedRecord = {
    place: { file: debtFile.value, index: 0 },
    record: { ...CLASS_DEBT_IN_A, file: fileA.value },
  };

  const request = {
    catalogue: CATALOGUE,
    content: {
      ...createCheckEngines({ catalogues: [CATALOGUE] }),
      symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
    },
    records: [debtOnClassInA],
    findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
    touched: { measured: "yes", paths: new Set([fileA.value]) },
    runs: [],
    measurements: { runs: [], tracked: [], excluded: [] },
    readComparison: () => ({
      base: {
        measured: "yes",
        placements: [debtOnClassInA],
      },
      ruleSets: ["hone"],
      coverage: { kind: "scoped", pairs: [], inapplicable: [] },
      measured: [],
      exceptions: [],
      projection: "current",
      changed: new Set([fileA.value]),
      renamed: new Map(),
    }),
  } satisfies Parameters<typeof answerCountedFindings>[0];

  const answered = answerCountedFindings(request);

  expect(answered).toMatchObject({
    outcome: "ok",
    value: {
      judged: "counted-debt",
      unmeasured: [],
      forfeited: [],
      answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value } }],
      checkTotals: [{ check: NO_CLASS_IN_A.check, landing: 0, observed: 1, files: [fileA.value] }],
      debtComparison: { issues: [{ kind: "base-unavailable" }] },
    },
  });
});

it("holds a head debt count to what it answers when an outside-party location held only at head answers one of its three findings, with the check's total held at landing", () => {
  const fileB = createRepoPath(FILE_B);
  assert(fileB.outcome === "ok");
  const idsAdapter = createRepoPath(IDS_ADAPTER);
  assert(idsAdapter.outcome === "ok");
  const debtFile = createRepoPath(DEBT_FILE);
  assert(debtFile.outcome === "ok");
  const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
  assert(importLocationsFile.outcome === "ok");
  const locatedUuidInIds: PlacedRecord = {
    place: { file: importLocationsFile.value, index: 0 },
    record: { ...LOCATED_UUID_IN_IDS, file: idsAdapter.value },
  };

  const debt: Debt = { ...IMPORT_DEBT, file: idsAdapter.value, findings: 2 };
  const head: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
  const landed: PlacedRecord = { ...head, record: { ...debt, findings: 3 } };
  const importInIds: CheckFinding = { ...UUID_IMPORT_IN_IDS, file: idsAdapter.value };
  const pair = { check: importInIds.check, file: idsAdapter.value };

  const answering = answerCountedFindings({
    catalogue: CATALOGUE,
    content: {
      ...createCheckEngines({ catalogues: [CATALOGUE] }),
      symptoms: new Map([["outside-import-past-a-boundary", { recipes: [] }]]),
    },
    records: [head, locatedUuidInIds],
    findings: [
      { ...importInIds, specifics: { "outside-party": "uuid" } },
      { ...importInIds, specifics: { "outside-party": "node:fs" } },
      { ...importInIds, specifics: { "outside-party": "node:path" } },
    ],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([idsAdapter.value]),
      landingRevision: "abc",
    },
    runs: [],
    measurements: { runs: [], tracked: [fileB.value, idsAdapter.value], excluded: [] },
    readComparison: () => ({
      base: { measured: "yes", placements: [landed] },
      ruleSets: [TOOL_RULE_SET],
      coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
      measured: [pair],
      exceptions: [],
      projection: "current",
      changed: new Set([idsAdapter.value]),
      renamed: new Map(),
    }),
  });

  expect(answering).toMatchObject({
    outcome: "ok",
    value: {
      checkTotals: [{ check: pair.check, landing: 3, observed: 3, files: [idsAdapter.value] }],
      debtComparison: { revision: "abc", issues: [] },
    },
  });
});

it("keeps findings reached only by a proposed broader outside-party location in the debt count", () => {
  const idsAdapter = createRepoPath(IDS_ADAPTER);
  assert(idsAdapter.outcome === "ok");
  const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
  assert(importLocationsFile.outcome === "ok");
  const locatedUuidInIds: PlacedRecord = {
    place: { file: importLocationsFile.value, index: 0 },
    record: { ...LOCATED_UUID_IN_IDS, file: idsAdapter.value },
  };

  const fs = {
    ...UUID_IMPORT_IN_IDS,
    file: idsAdapter.value,
    specifics: { "outside-party": "node:fs" },
  };
  const path = {
    ...UUID_IMPORT_IN_IDS,
    file: idsAdapter.value,
    specifics: { "outside-party": "node:path" },
  };
  const location: AuthorisedLocation = {
    ...CLASS_LOCATION_IN_A,
    file: idsAdapter.value,
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
  };
  const fromLanding: PlacedRecord = {
    ...locatedUuidInIds,
    record: {
      ...location,
      holding: {
        ...location.holding,
        binding: { "outside-party": { kind: "scheme-module", specifier: "node:fs" } },
      },
    },
  };
  const fromHead: PlacedRecord = {
    ...locatedUuidInIds,
    record: {
      ...location,
      holding: {
        ...location.holding,
        binding: { "outside-party": { kind: "scheme-module", specifier: "node:path" } },
      },
    },
  };
  const content = {
    ...createCheckEngines({ catalogues: [CATALOGUE] }),
    symptoms: new Map([["outside-import-past-a-boundary", { recipes: [] }]]),
  };
  const findings = [fs, path];

  const compared = filterFindingsForDebtComparison({
    catalogue: CATALOGUE,
    content,
    findings,
    answered: [
      { finding: fs, by: [fromLanding] },
      { finding: path, by: [fromHead] },
    ],
    landing: [fromLanding],
  });

  expect(compared).toEqual({ outcome: "ok", value: [path] });
});

it("counts head-only allowances as debt", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const authorisedFile = createRepoPath(AUTHORISED_FILE);
  assert(authorisedFile.outcome === "ok");
  const locatedClassInA: PlacedRecord = {
    place: { file: authorisedFile.value, index: 0 },
    record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
  };
  const finding = { ...NO_CLASS_IN_A, file: fileA.value };
  const content = {
    ...createCheckEngines({ catalogues: [CATALOGUE] }),
    symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
  };

  const compared = filterFindingsForDebtComparison({
    catalogue: CATALOGUE,
    content,
    findings: [finding],
    landing: [],
    answered: [{ finding, by: [locatedClassInA] }],
  });

  expect(compared).toEqual({ outcome: "ok", value: [finding] });
});

it("counts removed allowances as debt", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const authorisedFile = createRepoPath(AUTHORISED_FILE);
  assert(authorisedFile.outcome === "ok");
  const locatedClassInA: PlacedRecord = {
    place: { file: authorisedFile.value, index: 0 },
    record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
  };
  const finding = { ...NO_CLASS_IN_A, file: fileA.value };
  const content = {
    ...createCheckEngines({ catalogues: [CATALOGUE] }),
    symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
  };

  const compared = filterFindingsForDebtComparison({
    catalogue: CATALOGUE,
    content,
    findings: [finding],
    landing: [locatedClassInA],
    answered: [],
  });

  expect(compared).toEqual({ outcome: "ok", value: [finding] });
});

it("counts unjudged allowances as debt", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const authorisedFile = createRepoPath(AUTHORISED_FILE);
  assert(authorisedFile.outcome === "ok");
  const locatedClassInA: PlacedRecord = {
    place: { file: authorisedFile.value, index: 0 },
    record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
  };
  const carriedClassInA: PlacedRecord = {
    place: { file: authorisedFile.value, index: 1 },
    record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
  };
  const finding = { ...NO_CLASS_IN_A, file: fileA.value };
  const content = {
    ...createCheckEngines({ catalogues: [CATALOGUE] }),
    symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
  };

  const compared = filterFindingsForDebtComparison({
    catalogue: CATALOGUE,
    content,
    findings: [finding],
    landing: [carriedClassInA],
    answered: [{ finding, by: [locatedClassInA] }],
  });

  expect(compared).toEqual({ outcome: "ok", value: [finding] });
});

describe("answerFindings, debt counts", () => {
  const content = {
    ...createCheckEngines({ catalogues: [MIXED_ENGINES] }),
    symptoms: new Map([
      ["authored-class-or-this", { recipes: [] }],
      ["loop-keyword", { recipes: [] }],
      ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
    ]),
  };

  it("lists under stale a debt record whose count is above the findings it answers, with both counts, once every check it reaches was measured at its file", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA.value,
      findings: 3,
      holding: { held: "stated" },
    };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [counted],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [counted] }],
        stale: [{ reason: "over-counted", place: counted.place, debt, recorded: 3, answered: 1 }],
        debtCounts: [{ place: counted.place, debt, answered: 1 }],
      },
    });
  });

  it("judges the same over-count when the run compares counts against the landing", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };

    const answering = answerCountedFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [counted],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [inlineRun({ nativeExceptions: [{ ...DISABLE_IN_A, file: fileA.value }] })],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
      readComparison: () => ({
        base: { measured: "no", base: { state: "not-given" } },
        ruleSets: [],
        coverage: { kind: "scoped", pairs: [], inapplicable: [] },
        measured: [],
        exceptions: [],
        projection: "current",
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        judged: "counted-debt",
        checkTotals: [],
        held: [
          { exception: { ...DISABLE_IN_A, file: fileA.value, mechanism: AUDIT }, by: [counted] },
        ],
        stale: [{ reason: "over-counted", place: counted.place, debt, recorded: 2, answered: 0 }],
        debtCounts: [{ place: counted.place, debt, answered: 0 }],
        debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
      },
    });
  });

  it("counts every finding a debt answers beside a carried authorised location, so a count of all of them is not over-counted", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const carriedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 1 },
      record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
    };

    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const secondClass: CheckFinding = {
      ...NO_CLASS_IN_A,
      file: fileA.value,
      anchor: { line: 12, column: 1 },
    };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [carriedClassInA, counted],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }, secondClass],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
        debtFindingCounts: createFindingCounts({
          findings: [
            { check: "authored-class-or-this#class-syntax", file: fileA.value },
            { check: "authored-class-or-this#class-syntax", file: fileA.value },
          ],
        }),
        answered: [
          { finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [carriedClassInA, counted] },
          { finding: secondClass, by: [carriedClassInA, counted] },
        ],
        debtCounts: [{ place: counted.place, debt, answered: 2 }],
      },
    });
  });

  it("counts a debt that only a native exception other than an inline disable holds as answering no finding", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const eslintSuppressionsFile = createRepoPath("eslint-suppressions.json");
    assert(eslintSuppressionsFile.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA.value,
      holding: { held: "stated" },
    };
    const uncounted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [uncounted],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [
        {
          mechanism: AUDIT,
          nativeExceptions: [
            {
              ruleSet: "hone",
              kind: "suppression-entry",
              check: "authored-class-or-this#class-syntax",
              file: fileA.value,
              location: eslintSuppressionsFile.value,
            },
          ],
          coverableKinds: ["suppression-entry"],
          nestedConfigurations: [],
          unprojectedFolders: [],
        },
      ],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtCounts: [{ place: uncounted.place, debt, answered: 0 }],
      },
    });
  });

  it("judges no count on a debt whose reached checks were not all measured at its file, so a whole-symptom debt is not over-counted by the checks that ran", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const debt: StatedDebt = {
      ...CLASS_DEBT_IN_A,
      file: fileA.value,
      holding: { held: "stated" },
      findings: 3,
    };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [counted],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [counted] }],
      },
    });
  });

  it("judges no count on a forfeited debt", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA.value,
      findings: 3,
      holding: { held: "stated" },
    };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [counted],
      findings: [],
      touched: { measured: "yes", paths: new Set([fileA.value]) },
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: { ...NOTHING_ANSWERED, forfeited: [counted] },
    });
  });

  it("judges no count on debt carried from version 1", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const counted: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: AUTHORED_CLASS,
        reach: { reaches: "one-check", check: CLASS_SYNTAX },
        file: fileA.value,
        findings: 3,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };

    const answering = answerFindings({
      catalogue: MIXED_ENGINES,
      content,
      records: [counted],
      findings: [{ ...NO_CLASS_IN_A, file: fileA.value }],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value, fileB.value, idsAdapter.value],
        excluded: [],
      },
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({
          findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
        }),
        answered: [{ finding: { ...NO_CLASS_IN_A, file: fileA.value }, by: [counted] }],
      },
    });
  });
});

describe("answerCountedFindings, a count just written", () => {
  const MIXED_CATALOGUE = {
    catalogue: MIXED_ENGINES,
    content: {
      ...createCheckEngines({ catalogues: [MIXED_ENGINES] }),
      symptoms: new Map([
        ["authored-class-or-this", { recipes: [] }],
        ["loop-keyword", { recipes: [] }],
        ["outside-import-past-a-boundary", { recipes: [ADAPTER_PER_OUTSIDE_PARTY] }],
      ]),
    },
  };

  it("finds a debt counted with every finding beside a carried authorised location neither over-counted nor increased, with nothing changed", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const carriedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 1 },
      record: { ...CARRIED_CLASS_IN_A, file: fileA.value },
    };
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const classInA: CheckFinding = { ...NO_CLASS_IN_A, file: fileA.value };
    const secondClass: CheckFinding = { ...classInA, anchor: { line: 12, column: 1 } };
    const pair: CheckMeasurement = { check: classInA.check, file: fileA.value };

    const answering = answerCountedFindings({
      ...MIXED_CATALOGUE,
      records: [carriedClassInA, counted],
      findings: [classInA, secondClass],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA.value]),
        landingRevision: "abc",
      },
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value],
        excluded: [],
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [carriedClassInA, counted] },
        ruleSets: [TOOL_RULE_SET],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        exceptions: [],
        projection: "current",
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
        debtFindingCounts: createFindingCounts({ findings: [pair, pair] }),
        judged: "counted-debt",
        checkTotals: [],
        answered: [
          { finding: classInA, by: [carriedClassInA, counted] },
          { finding: secondClass, by: [carriedClassInA, counted] },
        ],
        debtCounts: [{ place: counted.place, debt, answered: 2 }],
        debtComparison: { revision: "abc", issues: [] },
      },
    });
  });

  it("observes for the comparison the same count it answers for a debt recorded below it, with nothing changed", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 1 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const classInA: CheckFinding = { ...NO_CLASS_IN_A, file: fileA.value };
    const secondClass: CheckFinding = { ...classInA, anchor: { line: 12, column: 1 } };
    const pair: CheckMeasurement = { check: classInA.check, file: fileA.value };

    const answering = answerCountedFindings({
      ...MIXED_CATALOGUE,
      records: [counted],
      findings: [classInA, secondClass],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA.value]),
        landingRevision: "abc",
      },
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value],
        excluded: [],
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [counted] },
        ruleSets: [TOOL_RULE_SET],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        exceptions: [],
        projection: "current",
        changed: new Set([fileA.value]),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        debtFindingCounts: createFindingCounts({ findings: [pair, pair] }),
        judged: "counted-debt",
        answered: [
          { finding: classInA, by: [counted] },
          { finding: secondClass, by: [counted] },
        ],
        debtCounts: [{ place: counted.place, debt, answered: 2 }],
        checkTotals: [{ check: pair.check, landing: 1, observed: 2, files: [fileA.value] }],
        debtComparison: {
          revision: "abc",
          issues: [
            { kind: "increased", check: pair.check, files: [fileA.value], ceiling: 1, observed: 2 },
          ],
        },
      },
    });
  });

  it("holds a head debt count to the count it answers at head, which a location added at head pays, not to the landing-filtered count", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 0 },
      record: { ...CLASS_LOCATION_IN_A, file: fileA.value },
    };

    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 0 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const landed: PlacedRecord = { ...counted, record: { ...debt, findings: 2 } };
    const classInA: CheckFinding = { ...NO_CLASS_IN_A, file: fileA.value };
    const secondClass: CheckFinding = { ...classInA, anchor: { line: 12, column: 1 } };
    const pair: CheckMeasurement = { check: classInA.check, file: fileA.value };

    const answering = answerCountedFindings({
      catalogue: MIXED_ENGINES,
      content: {
        ...createCheckEngines({ catalogues: [MIXED_ENGINES] }),
        symptoms: new Map([["authored-class-or-this", { recipes: [] }]]),
      },
      records: [counted, locatedClassInA],
      findings: [classInA, secondClass],
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: "abc" },
      runs: [],
      measurements: {
        runs: [walkerMeasured({ file: fileA.value })],
        tracked: [fileA.value],
        excluded: [],
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [landed] },
        ruleSets: [TOOL_RULE_SET],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        exceptions: [],
        projection: "current",
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_ANSWERED,
        judged: "counted-debt",
        answered: [
          { finding: classInA, by: [locatedClassInA] },
          { finding: secondClass, by: [locatedClassInA] },
        ],
        paid: [{ debt: counted, answeredBy: [locatedClassInA] }],
        checkTotals: [],
        debtComparison: { revision: "abc", issues: [] },
      },
    });
  });
});
