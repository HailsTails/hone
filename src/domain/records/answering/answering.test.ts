import { assert, describe, expect, it } from "vitest";

import type { CheckFinding, NamedGovernedRun } from "../../finding/governance.ts";
import {
  createCheckEngines,
  createRuleContent,
  type HeldCheck,
} from "../../language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Recipe,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../language-layer/symptom-catalogue.ts";
import type { Commit } from "../../repository/commit-types.ts";
import { createCommit } from "../../repository/commit.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { areRepoPaths } from "../../repository/repo-paths.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import type { BoundCheckException } from "../../runner/check-observations.ts";
import type { FolderFixtures } from "../../settings/folder-fixtures.ts";
import type { VendoredFolder } from "../../settings/vendored.ts";
import type {
  AuthorisedLocation,
  Debt,
  PlacedRecord,
  StatedDebt,
  SymptomReach,
} from "../hone-records/hone-record.ts";
import type { RunMeasurement, RunMeasurements } from "../measurement/measured-at.ts";
import type { WhyChain } from "../why-chain.ts";
import {
  type Answering,
  answerCountedFindings,
  answerFindings,
  createCountedChecksAnswerer,
  filterFindingsForDebtComparison,
  type StaleReason,
  type StaleRecord,
} from "./answering.ts";
import type { CheckCount, MiscountedDebt } from "./debt-counts.ts";
import { createFindingCounts } from "./finding-counts.ts";

const CLASS_SYNTAX_ADDRESS = "authored-class-or-this#class-syntax";

const CLASS_SYNTAX_TWO: CheckCount = {
  check: CLASS_SYNTAX_ADDRESS,
  answered: 2,
};

const TWO_ANSWERED = { answered: 2, checks: [CLASS_SYNTAX_TWO] };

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

const WALKER = "walker" as const;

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

const createCheck = (request: {
  readonly name: string;
  readonly symptom: SymptomAddress;
  readonly page: string;
}): Check => ({
  ...request,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
});

const CLASS_SYNTAX = createCheck({
  name: "class-syntax",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-syntax.md",
});

const THIS_KEYWORD = createCheck({
  name: "this-keyword",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/this-keyword.md",
});

const IMPORT_OR_REQUIRE: Check = {
  ...createCheck({
    name: "import-or-require",
    symptom: OUTSIDE_IMPORT,
    page: "outside-import-past-a-boundary/import-or-require.md",
  }),
  findingSpecifics: ["outside-party"],
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const UNLISTED_CAST_SITE: Check = {
  ...createCheck({
    name: "unlisted-cast-site",
    symptom: CLAIMED_TYPE,
    page: "claimed-type/unlisted-cast-site.md",
  }),
  findingSpecifics: ["target-type"],
};

const FOR_OF = createCheck({
  name: "for-of",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/for-of.md",
});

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

const CLAIMED_TYPE_SYMPTOM: Symptom = {
  ...CLAIMED_TYPE,
  title: "Claimed type",
  seen: "A value cast to a type the checker never proved.",
  mayIndicate: [],
  breachUsuallySits: "at the boundary that reads the value",
  recipes: [],
  correctUses: [
    { situation: "the boundary parser", kind: AUTHORISED_LOCATION_KIND, binds: ["target-type"] },
  ],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [ADAPTER_PER_OUTSIDE_PARTY],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [OUTSIDE_IMPORT_SYMPTOM, CLAIMED_TYPE_SYMPTOM],
  reviewOnlyChecks: [],
  checks: [CLASS_SYNTAX, THIS_KEYWORD, FOR_OF, IMPORT_OR_REQUIRE, UNLISTED_CAST_SITE],
  namedBans: [{ outsideDependency: "lodash" }],
};

const HELD_CHECKS: readonly HeldCheck<"recipes">[] = [
  { ...CLASS_SYNTAX, heldSymptom: { recipes: [] } },
  { ...THIS_KEYWORD, heldSymptom: { recipes: [] } },
  { ...FOR_OF, heldSymptom: { recipes: [] } },
  { ...IMPORT_OR_REQUIRE, heldSymptom: { recipes: [ADAPTER_PER_OUTSIDE_PARTY] } },
  { ...UNLISTED_CAST_SITE, heldSymptom: { recipes: [] } },
];

const CATALOGUE_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const CATALOGUE_ENGINES = createCheckEngines({ catalogues: [{ checks: HELD_CHECKS }] });

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const WEB_FILE = "packages/web/x.ts";

const PACKAGES_WEB = "packages/web";

const IDS_ADAPTER = "src/adapters/ids/make-id.ts";

const PACKAGE_JSON = "package.json";

const DEBT_FILE = "hone-records/debt/authored-class-or-this.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/authored-class-or-this.json";

const IMPORT_LOCATIONS_FILE =
  "hone-records/authorised-locations/outside-import-past-a-boundary.json";

const DEVIATIONS_FILE = "hone-records/deviations/adapter-per-outside-party.json";

const A_BOUNDARY_JSON = "hone-records/debt/outside-import-past-a-boundary.json";

const createNoClassInA = (paths: { readonly fileA: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "authored-class-or-this#class-syntax",
  file: paths.fileA,
  anchor: { line: 3, column: 5 },
  snippet: "class A {}",
  engine: WALKER,
});

const createNoThisInA = (paths: { readonly fileA: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "authored-class-or-this#this-keyword",
  file: paths.fileA,
  anchor: { line: 4, column: 7 },
  snippet: "this.total",
  engine: WALKER,
});

const createForOfInA = (paths: { readonly fileA: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "loop-keyword#for-of",
  file: paths.fileA,
  anchor: { line: 9, column: 2 },
  snippet: "a loop over the orders",
  engine: WALKER,
});

const createUuidImportInIds = (paths: { readonly idsAdapter: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#import-or-require",
  file: paths.idsAdapter,
  anchor: { line: 1, column: 0 },
  snippet: "banned third-party import: uuid — use its recorded wrapping boundary",
  engine: WALKER,
});

const createLodashImportInA = (paths: { readonly fileA: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#import-or-require",
  file: paths.fileA,
  anchor: { line: 1, column: 0 },
  snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
  engine: WALKER,
});

const createClassDebtInA = (paths: { readonly fileA: RepoPath }): Debt => ({
  kind: "debt",
  symptom: AUTHORED_CLASS,
  reach: WHOLE_SYMPTOM,
  file: paths.fileA,
  holding: { held: "stated" },
});

const createDebtOnClassInA = (paths: {
  readonly fileA: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.debtFile, index: 0 },
  record: createClassDebtInA(paths),
});

const createDebtOnClassInB = (paths: {
  readonly fileA: RepoPath;
  readonly fileB: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.debtFile, index: 1 },
  record: { ...createClassDebtInA(paths), file: paths.fileB },
});

const createDebtOnClassSyntaxInA = (paths: {
  readonly fileA: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.debtFile, index: 2 },
  record: { ...createClassDebtInA(paths), reach: { reaches: "one-check", check: CLASS_SYNTAX } },
});

const createClassLocationInA = (paths: { readonly fileA: RepoPath }): AuthorisedLocation => ({
  kind: "authorised-location",
  symptom: AUTHORED_CLASS,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
  file: paths.fileA,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
});

const createLocatedClassInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 0 },
  record: createClassLocationInA(paths),
});

const createCarriedClassInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 1 },
  record: {
    ...createClassLocationInA(paths),
    holding: {
      binding: {},
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  },
});

const createEstablishedClassInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 2 },
  record: {
    ...createClassLocationInA(paths),
    holding: {
      binding: {},
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    },
  },
});

const createLocatedClassSyntaxInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 3 },
  record: {
    ...createClassLocationInA(paths),
    reach: { reaches: "one-check", check: CLASS_SYNTAX },
  },
});

const createLocatedThisKeywordInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 4 },
  record: {
    ...createClassLocationInA(paths),
    reach: { reaches: "one-check", check: THIS_KEYWORD },
  },
});

const createDebtOnImportsInIds = (paths: {
  readonly idsAdapter: RepoPath;
  readonly aBoundaryJson: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.aBoundaryJson, index: 0 },
  record: {
    kind: "debt",
    symptom: OUTSIDE_IMPORT,
    reach: WHOLE_SYMPTOM,
    file: paths.idsAdapter,
    holding: { held: "stated" },
  },
});

const createRowLocation = (request: {
  readonly readRow: RepoPath;
  readonly castLocationsFile: RepoPath;
  readonly check: Check;
}): PlacedRecord => ({
  place: { file: request.castLocationsFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: request.check },
    file: request.readRow,
    holding: {
      binding: { "target-type": "RowShape" },
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    },
  },
});

const createLocatedUuidInIds = (paths: {
  readonly idsAdapter: RepoPath;
  readonly importLocationsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.importLocationsFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
    file: paths.idsAdapter,
    holding: {
      binding: { "outside-party": { kind: "package", dependency: "uuid" } },
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    },
  },
});

const createPartyImportInIds = (request: {
  readonly idsAdapter: RepoPath;
  readonly party: string;
  readonly line: number;
}): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#import-or-require",
  file: request.idsAdapter,
  anchor: { line: request.line, column: 0 },
  snippet: `banned third-party import: ${request.party} — use its recorded wrapping boundary`,
  engine: WALKER,
  specifics: { "outside-party": request.party },
});

const createUnboundLocationInIds = (paths: {
  readonly idsAdapter: RepoPath;
  readonly importLocationsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.importLocationsFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
    file: paths.idsAdapter,
    holding: {
      binding: {},
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    },
  },
});

const createPartyLocationInIds = (request: {
  readonly idsAdapter: RepoPath;
  readonly importLocationsFile: RepoPath;
  readonly party: string;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.importLocationsFile, index: request.index },
  record: {
    kind: "authorised-location",
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
    file: request.idsAdapter,
    holding: {
      binding: { "outside-party": { kind: "package", dependency: request.party } },
      held: "stated",
      owing: {
        matches: "not-the-catalogue",
        note: { kind: "unknown-case", case: "meets-an-outside-party", owes: "no-leak" },
      },
      whyChain: CAUSAL_WHY_CHAIN,
    },
  },
});

const createAdapterDeviationInA = (paths: {
  readonly fileA: RepoPath;
  readonly deviationsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.deviationsFile, index: 0 },
  record: {
    kind: "deviation",
    recipe: ADAPTER_PER_OUTSIDE_PARTY,
    file: paths.fileA,
    reasonFails: "The import is used once, in a script.",
    evidence: "src/a.ts:1.",
    ruleHolds: "Nothing past the script sees it.",
  },
});

const NOTHING_TOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const NOTHING_MEASURED: RunMeasurements = {
  runs: [],
  tracked: [],
  nestedRepositories: [],
  generated: [],
  excluded: [],
  fixtures: [],
  vendored: [],
  vendoredEdits: { readers: [], files: [] },
};

const createWalkerRun = (request: { readonly file: RepoPath }): RunMeasurement => ({
  engine: WALKER,
  selected: [
    "authored-class-or-this#class-syntax",
    "authored-class-or-this#class-heritage",
    "authored-class-or-this#this-keyword",
    "outside-import-past-a-boundary#import-or-require",
    "claimed-type#unlisted-cast-site",
    "loop-keyword#for-of",
  ],
  generatedReaders: [],
  inapplicable: [],
  measured: [
    { check: "authored-class-or-this#class-syntax", file: request.file },
    { check: "authored-class-or-this#class-heritage", file: request.file },
    { check: "authored-class-or-this#this-keyword", file: request.file },
    { check: "outside-import-past-a-boundary#import-or-require", file: request.file },
    { check: "claimed-type#unlisted-cast-site", file: request.file },
    { check: "loop-keyword#for-of", file: request.file },
  ],
});

const createMeasuredFile = (request: { readonly file: RepoPath }): RunMeasurements => ({
  ...NOTHING_MEASURED,
  runs: [createWalkerRun({ file: request.file })],
  tracked: [request.file],
});

const createFileATouched = (paths: { readonly fileA: RepoPath }): TouchedSet => ({
  measured: "yes",
  paths: new Set([paths.fileA]),
});

const UNMEASURED: TouchedSet = { measured: "no", base: { state: "not-given" } };

const ELSEWHERE: TouchedSet = { measured: "elsewhere" };

const createDisableInA = (paths: { readonly fileA: RepoPath }) =>
  ({
    ruleSet: "hone",
    kind: "inline-disable",
    check: "authored-class-or-this#class-syntax",
    file: paths.fileA,
    line: 4,
    text: "// eslint-disable-next-line",
    reach: "one-check",
    extent: "lines",
  }) satisfies BoundCheckException;

const createScriptRuleOff = (paths: { readonly packageJson: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "command-line-option",
  check: "authored-class-or-this#class-syntax",
  location: paths.packageJson,
  script: "lint",
  option: "--rule no-class:off",
  cause: { kind: "weakens-run" },
});

const createInlineRun = (request: {
  readonly nativeExceptions: readonly BoundCheckException[];
}): NamedGovernedRun => ({
  engine: WALKER,
  nativeExceptions: request.nativeExceptions,
  coverableKinds: ["inline-disable", "command-line-option"],
  unprojectedFolders: [],
});

const staleFor = (request: {
  readonly placed: PlacedRecord;
  readonly reason: StaleReason;
}): StaleRecord => request;

const creditedNothing = (placed: PlacedRecord): StaleRecord =>
  staleFor({ placed, reason: "credited-nothing" });

const NO_DIRECTIVES = { landing: [], exceptions: [], projection: "current" } as const;

const NOTHING_ANSWERED = {
  judged: "touched-debt",
  unmeasured: [],
  findings: [],
  answered: [],
  held: [],
  stale: [],
  lacking: [],
  unreported: [],
  unjudged: [],
  forfeited: [],
  paid: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
};

const MISCOUNTED = { reason: "miscounted", measured: "every-check" } satisfies Pick<
  MiscountedDebt,
  "reason" | "measured"
>;

const ANSWERING_PATHS = {
  fileA: FILE_A,
  fileB: FILE_B,
  idsAdapter: IDS_ADAPTER,
  debtFile: DEBT_FILE,
};

describe("answerFindings with no records", () => {
  it("keeps every finding and lists nothing else", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      findings: [noClassInA],
    });
  });
});

describe("answerFindings, answer", () => {
  it.each([
    {
      name: "debt",
      over: (paths: {
        readonly fileA: RepoPath;
        readonly debtFile: RepoPath;
        readonly noClassInA: CheckFinding;
      }) => {
        const placed = createDebtOnClassInA(paths);
        return { placed, unjudged: [], debtFindings: [paths.noClassInA] };
      },
    },
    {
      name: "authorised location",
      over: (paths: { readonly fileA: RepoPath; readonly authorisedFile: RepoPath }) => {
        const placed = createLocatedClassInA(paths);
        return { placed, unjudged: [], debtFindings: [] };
      },
    },
    {
      name: "carried authorised location",
      over: (paths: {
        readonly fileA: RepoPath;
        readonly authorisedFile: RepoPath;
        readonly noClassInA: CheckFinding;
      }) => {
        const placed = createCarriedClassInA(paths);
        return {
          placed,
          unjudged: [{ placed, cause: "base-not-measured" }],
          debtFindings: [paths.noClassInA],
        };
      },
    },
  ] as const)(
    "answers a finding whose symptom and file the $name names, and leaves it out of findings",
    ({ over }) => {
      const fileA = createRepoPath(FILE_A);
      assert(fileA.outcome === "ok");
      const authorisedFile = createRepoPath(AUTHORISED_FILE);
      assert(authorisedFile.outcome === "ok");
      const debtFile = createRepoPath(DEBT_FILE);
      assert(debtFile.outcome === "ok");
      const noClassInA = createNoClassInA({ fileA: fileA.value });
      const { placed, unjudged, debtFindings } = over({
        fileA: fileA.value,
        authorisedFile: authorisedFile.value,
        debtFile: debtFile.value,
        noClassInA,
      });

      const answering = answerFindings({
        content: CATALOGUE_CONTENT,
        engines: CATALOGUE_ENGINES,
        records: [placed],
        findings: [noClassInA],
        touched: NOTHING_TOUCHED,
        runs: [],
        measurements: NOTHING_MEASURED,
      });

      expect(answering).toEqual({
        ...NOTHING_ANSWERED,
        answered: [{ finding: noClassInA, by: [placed] }],
        unjudged,
        debtFindingCounts: createFindingCounts({ findings: debtFindings }),
      });
    },
  );

  it("answers by a deviation from a recipe of the finding's symptom at its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const uuidInA: CheckFinding = {
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
      file: fileA.value,
      specifics: { "outside-party": "uuid" },
    };
    const adapterDeviationInA = createAdapterDeviationInA({
      fileA: fileA.value,
      deviationsFile: deviationsFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [adapterDeviationInA],
      findings: [uuidInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [{ finding: uuidInA, by: [adapterDeviationInA] }],
    });
  });

  it("does not answer a finding raised by a banned import by a deviation, and lists the deviation as stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const lodashSubpath: CheckFinding = {
      ...createLodashImportInA({ fileA: fileA.value }),
      specifics: { "outside-party": "lodash/fp" },
    };
    const adapterDeviationInA = createAdapterDeviationInA({
      fileA: fileA.value,
      deviationsFile: deviationsFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [adapterDeviationInA],
      findings: [lodashSubpath],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: fileA.value },
        ],
      }),
      findings: [lodashSubpath],
      stale: [creditedNothing(adapterDeviationInA)],
    });
  });

  it("does not answer an import finding whose outside party is not reported by a deviation, since it may be a named ban", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA = createAdapterDeviationInA({
      fileA: fileA.value,
      deviationsFile: deviationsFile.value,
    });
    const lodashImportInA = createLodashImportInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [adapterDeviationInA],
      findings: [lodashImportInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: fileA.value },
        ],
      }),
      findings: [lodashImportInA],
      stale: [creditedNothing(adapterDeviationInA)],
    });
  });

  it("answers by an authorised location bound to an outside party an import of that party, by its subpath too", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const uuidSubpath: CheckFinding = {
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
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

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [uuidLocationInIds],
      findings: [uuidSubpath],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [{ finding: uuidSubpath, by: [uuidLocationInIds] }],
    });
  });

  it("does not answer by an authorised location bound to an outside party an import of another party in its file, and lists it stale", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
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
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
      snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
      specifics: { "outside-party": "lodash" },
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [uuidLocationInIds],
      findings: [lodashInIds],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: idsAdapter.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
        ],
      }),
      findings: [lodashInIds],
      stale: [creditedNothing(uuidLocationInIds)],
    });
  });

  it("answers by an authorised location bound to RowShape the cast to RowShape only, keeping the cast to OtherShape in its file", () => {
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const castLocationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(castLocationsFile.outcome === "ok");
    const castToRow: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "claimed-type#unlisted-cast-site",
      file: readRow.value,
      anchor: { line: 3, column: 10 },
      snippet: "JSON.parse(text) as RowShape",
      engine: WALKER,
      specifics: { "target-type": "RowShape" },
    };
    const castToOther: CheckFinding = {
      ...castToRow,
      anchor: { line: 7, column: 10 },
      snippet: "JSON.parse(text) as OtherShape",
      specifics: { "target-type": "OtherShape" },
    };
    const rowLocation = createRowLocation({
      readRow: readRow.value,
      castLocationsFile: castLocationsFile.value,
      check: UNLISTED_CAST_SITE,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [rowLocation],
      findings: [castToRow, castToOther],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [{ finding: castToRow, by: [rowLocation] }],
      findings: [castToOther],
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "claimed-type#unlisted-cast-site", file: readRow.value }],
      }),
    });
  });

  it("lists a location bound to RowShape once as unreported, not stale, where none of its file's casts reports a target", () => {
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const castLocationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(castLocationsFile.outcome === "ok");
    const castWithNoTarget: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "claimed-type#unlisted-cast-site",
      file: readRow.value,
      anchor: { line: 3, column: 10 },
      snippet: "JSON.parse(text) as RowShape",
      engine: WALKER,
    };
    const secondCastWithNoTarget: CheckFinding = {
      ...castWithNoTarget,
      anchor: { line: 7, column: 10 },
    };
    const rowLocation = createRowLocation({
      readRow: readRow.value,
      castLocationsFile: castLocationsFile.value,
      check: UNLISTED_CAST_SITE,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [rowLocation],
      findings: [castWithNoTarget, secondCastWithNoTarget],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      findings: [castWithNoTarget, secondCastWithNoTarget],
      unreported: [
        {
          placed: rowLocation,
          unreported: [{ specific: "target-type", check: "claimed-type#unlisted-cast-site" }],
        },
      ],
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "claimed-type#unlisted-cast-site", file: readRow.value },
          { check: "claimed-type#unlisted-cast-site", file: readRow.value },
        ],
      }),
    });
  });

  it("lists a location as lacking, not unreported, where its site reports a party it doesn't bind and no target it binds", () => {
    const readRow = createRepoPath("src/rows/read-row.ts");
    assert(readRow.outcome === "ok");
    const castLocationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(castLocationsFile.outcome === "ok");
    const castWithPartyOnly: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "claimed-type#unlisted-cast-site",
      file: readRow.value,
      anchor: { line: 3, column: 10 },
      snippet: "JSON.parse(text) as RowShape",
      engine: WALKER,
      specifics: { "outside-party": "zod" },
    };
    const castSite: Check = {
      ...UNLISTED_CAST_SITE,
      findingSpecifics: ["outside-party", "target-type"],
    };
    const rowLocation = createRowLocation({
      readRow: readRow.value,
      castLocationsFile: castLocationsFile.value,
      check: castSite,
    });

    const answering = answerFindings({
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              ...CATALOGUE,
              symptoms: [
                {
                  ...CLAIMED_TYPE_SYMPTOM,
                  correctUses: [
                    {
                      situation: "the boundary parser",
                      kind: AUTHORISED_LOCATION_KIND,
                      binds: ["outside-party", "target-type"],
                    },
                  ],
                },
              ],
              checks: [castSite],
            },
          },
        ],
      }),
      engines: CATALOGUE_ENGINES,
      records: [rowLocation],
      findings: [castWithPartyOnly],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      findings: [castWithPartyOnly],
      lacking: [{ placed: rowLocation, lacking: ["outside-party"] }],
      debtFindingCounts: createFindingCounts({ findings: [castWithPartyOnly] }),
    });
  });

  it("credits every record that holds the finding, in the records' order", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const uuidImport: CheckFinding = {
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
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
    const locatedUuidInIds = createLocatedUuidInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedUuidInIds, uuidLocationInIds],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: uuidImport,
          by: [locatedUuidInIds, uuidLocationInIds],
        },
      ],
    });
  });

  it("does not answer by a location that binds none of what the finding reports, and lists what its binding lacks", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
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
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
    };
    const uuidImport: CheckFinding = {
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
      specifics: { "outside-party": "uuid" },
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [fileWideLocation],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
        ],
      }),
      findings: [uuidImport],
      lacking: [{ placed: fileWideLocation, lacking: ["outside-party"] }],
    });
  });

  it("lists a carried location that binds no party as stale once established locations answer every party its file reports", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const carriedLocation = createUnboundLocationInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
    });
    const uuidLocation = createPartyLocationInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
      party: "uuid",
      index: 1,
    });
    const zodLocation = createPartyLocationInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
      party: "zod",
      index: 2,
    });
    const uuidImport = createPartyImportInIds({
      idsAdapter: idsAdapter.value,
      party: "uuid",
      line: 1,
    });
    const zodImport = createPartyImportInIds({
      idsAdapter: idsAdapter.value,
      party: "zod",
      line: 2,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [carriedLocation, uuidLocation, zodLocation],
      findings: [uuidImport, zodImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: idsAdapter.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        { finding: uuidImport, by: [uuidLocation] },
        { finding: zodImport, by: [zodLocation] },
      ],
      stale: [creditedNothing(carriedLocation)],
    });
  });

  it("lists what a carried location lacks only for the parties no other record answers", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const carriedLocation = createUnboundLocationInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
    });
    const uuidLocation = createPartyLocationInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
      party: "uuid",
      index: 1,
    });
    const uuidImport = createPartyImportInIds({
      idsAdapter: idsAdapter.value,
      party: "uuid",
      line: 1,
    });
    const zodImport = createPartyImportInIds({
      idsAdapter: idsAdapter.value,
      party: "zod",
      line: 2,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [carriedLocation, uuidLocation],
      findings: [uuidImport, zodImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
        ],
      }),
      findings: [zodImport],
      answered: [{ finding: uuidImport, by: [uuidLocation] }],
      lacking: [{ placed: carriedLocation, lacking: ["outside-party"] }],
    });
  });

  it("does not answer a finding in a file the record does not name", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInB: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "authored-class-or-this#class-syntax",
      file: fileB.value,
      anchor: { line: 8, column: 1 },
      snippet: "class B {}",
      engine: WALKER,
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [noClassInB],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileB.value }],
      }),
      findings: [noClassInB],
      stale: [creditedNothing(debtOnClassInA)],
    });
  });

  it("does not answer a finding of a symptom the record does not name", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const forOfInA = createForOfInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [forOfInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "loop-keyword#for-of", file: fileA.value }],
      }),
      findings: [forOfInA],
      stale: [creditedNothing(debtOnClassInA)],
    });
  });

  it("does not answer a finding whose check the catalogue names no symptom for", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const uncataloguedInA: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "unknown-symptom#nowhere",
      file: fileA.value,
      anchor: { line: 1, column: 0 },
      snippet: "nowhere",
      engine: WALKER,
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [uncataloguedInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "unknown-symptom#nowhere", file: fileA.value }],
      }),
      findings: [uncataloguedInA],
      stale: [creditedNothing(debtOnClassInA)],
    });
  });
});

describe("answerFindings, forfeit", () => {
  it("forfeits debt whose file was touched, and it answers nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [noClassInA],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      findings: [noClassInA],
      forfeited: [debtOnClassInA],
    });
  });

  it("answers by debt whose file was touched when another run assesses forfeiture", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [noClassInA],
      touched: ELSEWHERE,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [{ finding: noClassInA, by: [debtOnClassInA] }],
    });
  });

  it("does not forfeit an authorised location whose file was touched", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedClassInA],
      findings: [noClassInA],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassInA],
        },
      ],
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
      const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
      const noClassInA = createNoClassInA({ fileA: fileA.value });

      const answering = answerFindings({
        content: CATALOGUE_CONTENT,
        engines: CATALOGUE_ENGINES,
        records: [debtOnClassInA],
        findings: [noClassInA],
        touched,
        runs: [],
        measurements: NOTHING_MEASURED,
      });

      expect(answering).toEqual({
        ...NOTHING_ANSWERED,
        unmeasured,
        answered: [{ finding: noClassInA, by: [debtOnClassInA] }],
        debtFindingCounts: createFindingCounts({ findings: [noClassInA] }),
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
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });
    const noThisInA = createNoThisInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassSyntaxInA],
      findings: [noClassInA, noThisInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#this-keyword", file: fileA.value }],
      }),
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassSyntaxInA],
        },
        { finding: noThisInA, by: [debtOnClassInA] },
      ],
    });
  });

  it("does not answer by either reach when the finding names a check its engine does not measure", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInAByEslint: CheckFinding = {
      ...createNoClassInA({ fileA: fileA.value }),
      engine: ESLINT,
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedClassSyntaxInA, debtOnClassInA],
      findings: [noClassInAByEslint],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      findings: [noClassInAByEslint],
      stale: [creditedNothing(locatedClassSyntaxInA), creditedNothing(debtOnClassInA)],
    });
  });

  it("lists an inline disable of a check that an authorised location on another check of its symptom does not name", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedThisKeywordInA = createLocatedThisKeywordInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedThisKeywordInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      stale: [creditedNothing(locatedThisKeywordInA)],
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });
});

describe("answerFindings, paid debt", () => {
  it("lists debt as paid where an authorised location also holds its symptom and file, with the authorised location answering in its place", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedClassInA, debtOnClassInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedClassInA],
        },
      ],
    });
  });

  it("does not pay debt on a file where nothing is found, and lists it stale beside the authorised location", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(debtOnClassInA), creditedNothing(locatedClassInA)],
    });
  });

  it("does not pay debt whose file holds findings only of another symptom, and lists it stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const forOfInA = createForOfInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassInA],
      findings: [forOfInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "loop-keyword#for-of", file: fileA.value }],
      }),
      findings: [forOfInA],
      stale: [creditedNothing(debtOnClassInA), creditedNothing(locatedClassInA)],
    });
  });

  it("does not pay debt by an authorised location naming a check its symptom does not have, which answers nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedUnknownCheckInA: PlacedRecord = {
      place: { file: authorisedFile.value, index: 5 },
      record: {
        ...createClassLocationInA({ fileA: fileA.value }),
        reach: { reaches: "unknown-check", check: "class-keyword" },
      },
    };
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedUnknownCheckInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [{ finding: noClassInA, by: [debtOnClassInA] }],
      stale: [creditedNothing(locatedUnknownCheckInA)],
    });
  });

  it("names every record that answers in paid debt's place, in the records' order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const establishedClassInA = createEstablishedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassInA, establishedClassInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassInA, establishedClassInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedClassInA, establishedClassInA],
        },
      ],
    });
  });

  it("does not pay debt that a carried authorised location unjudged at the base also holds, and both answer, the location listed unjudged", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const carriedClassInA = createCarriedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [carriedClassInA, debtOnClassInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [
        {
          finding: noClassInA,
          by: [carriedClassInA, debtOnClassInA],
        },
      ],
      unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
    });
  });

  it("pays debt that a carried authorised location established at the base also holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const establishedClassInA = createEstablishedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [establishedClassInA, debtOnClassInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [establishedClassInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [establishedClassInA],
        },
      ],
    });
  });

  it("pays debt on one check that an authorised location on the whole symptom also holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassSyntaxInA = createDebtOnClassSyntaxInA({
      fileA: fileA.value,
      debtFile: debtFile.value,
    });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassSyntaxInA, locatedClassInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassSyntaxInA,
          answeredBy: [locatedClassInA],
        },
      ],
    });
  });

  it("pays debt on the whole symptom when every finding it held was answered by an authorised location on one check, which holds only part of its reach", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassSyntaxInA],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassSyntaxInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedClassSyntaxInA],
        },
      ],
    });
  });

  it("pays debt on imports when every import it held was of the outside party an authorised location is bound to", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const aBoundaryJson = createRepoPath(A_BOUNDARY_JSON);
    assert(aBoundaryJson.outcome === "ok");
    const uuidImport: CheckFinding = {
      ...createUuidImportInIds({ idsAdapter: idsAdapter.value }),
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
    const debtOnImportsInIds = createDebtOnImportsInIds({
      idsAdapter: idsAdapter.value,
      aBoundaryJson: aBoundaryJson.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnImportsInIds, uuidLocationInIds],
      findings: [uuidImport],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [{ finding: uuidImport, by: [uuidLocationInIds] }],
      paid: [
        {
          debt: debtOnImportsInIds,
          answeredBy: [uuidLocationInIds],
        },
      ],
    });
  });

  it("names every record that answered in paid debt's place across the findings it held, in the records' order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedThisKeywordInA = createLocatedThisKeywordInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });
    const noThisInA = createNoThisInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedThisKeywordInA, locatedClassSyntaxInA],
      findings: [noClassInA, noThisInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassSyntaxInA],
        },
        {
          finding: noThisInA,
          by: [locatedThisKeywordInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedThisKeywordInA, locatedClassSyntaxInA],
        },
      ],
    });
  });

  it("does not name a record that answered no finding the debt held among those that paid it", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const locatedThisKeywordInA = createLocatedThisKeywordInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noThisInA = createNoThisInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassSyntaxInA, locatedThisKeywordInA],
      findings: [noThisInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noThisInA,
          by: [locatedThisKeywordInA],
        },
      ],
      stale: [creditedNothing(locatedClassSyntaxInA)],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedThisKeywordInA],
        },
      ],
    });
  });

  it("answers by the authorised location its own outside party's imports and by the debt every other import", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const aBoundaryJson = createRepoPath(A_BOUNDARY_JSON);
    assert(aBoundaryJson.outcome === "ok");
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
    const uuidImportInIds = createUuidImportInIds({ idsAdapter: idsAdapter.value });
    const lodashInIds: CheckFinding = {
      ...uuidImportInIds,
      anchor: { line: 2, column: 0 },
      snippet: "banned third-party import: lodash — use its recorded wrapping boundary",
    };
    const uuidImport: CheckFinding = {
      ...uuidImportInIds,
      specifics: { "outside-party": "uuid" },
    };
    const lodashImport: CheckFinding = { ...lodashInIds, specifics: { "outside-party": "lodash" } };
    const debtOnImportsInIds = createDebtOnImportsInIds({
      idsAdapter: idsAdapter.value,
      aBoundaryJson: aBoundaryJson.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnImportsInIds, uuidLocationInIds],
      findings: [uuidImport, lodashImport, lodashInIds],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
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
    });
  });

  it("does not pay debt that was forfeited, and the authorised location answers", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassInA],
      findings: [noClassInA],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: noClassInA,
          by: [locatedClassInA],
        },
      ],
      forfeited: [debtOnClassInA],
    });
  });
});

describe("answerFindings, stale", () => {
  it("lists a record in force that answers no finding", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(locatedClassInA)],
    });
  });

  it("does not list a forfeited record as stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      forfeited: [debtOnClassInA],
    });
  });

  it("does not list a dependency record as stale, since no check asks for one yet", () => {
    const dependenciesFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependenciesFile.outcome === "ok");

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [
        {
          place: { file: dependenciesFile.value, index: 0 },
          record: {
            kind: "dependency-record",
            dependency: "zod",
            nativeWay: "hand-written parsing",
            whyNotEnough: "Each adapter would repeat its checks.",
          },
        },
      ],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual(NOTHING_ANSWERED);
  });

  it("keeps stale records in the records' order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
    const debtOnClassInB = createDebtOnClassInB({
      fileA: fileA.value,
      fileB: fileB.value,
      debtFile: debtFile.value,
    });
    const locatedUuidInIds = createLocatedUuidInIds({
      idsAdapter: idsAdapter.value,
      importLocationsFile: importLocationsFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInB, locatedUuidInIds],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileB.value }), createWalkerRun({ file: idsAdapter.value })],
        tracked: [fileB.value, idsAdapter.value],
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(debtOnClassInB), creditedNothing(locatedUuidInIds)],
    });
  });
});

describe("answerFindings, natives held", () => {
  it("lists as held by debt, not unrecorded, an inline disable that debt on its check's symptom at its file holds, and the debt is not stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      held: [
        {
          exception: { ...disableInA, engine: WALKER },
          by: [debtOnClassInA],
        },
      ],
    });
  });

  it("lists as held by the record answering in paid debt's place an inline disable that record holds, and that record is not stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA, locatedClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: NOTHING_MEASURED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      held: [
        {
          exception: { ...disableInA, engine: WALKER },
          by: [locatedClassInA],
        },
      ],
      paid: [
        {
          debt: debtOnClassInA,
          answeredBy: [locatedClassInA],
        },
      ],
    });
  });

  it("does not list as held a config override that debt on its check's symptom at its file holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value })],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: NOTHING_MEASURED,
      runs: [
        {
          engine: WALKER,
          nativeExceptions: [
            {
              ruleSet: "hone",
              kind: "config-override",
              check: "authored-class-or-this#class-syntax",
              file: fileA.value,
            },
          ],
          coverableKinds: ["config-override"],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answering).toEqual(NOTHING_ANSWERED);
  });

  it("lists, attributed to its engine, an inline disable no record holds", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });

  it("lists an inline disable whose record names another file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInB = createDebtOnClassInB({
      fileA: fileA.value,
      fileB: fileB.value,
      debtFile: debtFile.value,
    });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInB],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: createMeasuredFile({ file: fileB.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      stale: [creditedNothing(debtOnClassInB)],
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });

  it("lists a native exception of a kind its run does not make coverable, and the record matching it is stale", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: createMeasuredFile({ file: fileA.value }),
      runs: [
        {
          engine: WALKER,
          nativeExceptions: [disableInA],
          coverableKinds: [],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      stale: [creditedNothing(debtOnClassInA)],
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });

  it("lists an inline disable that only forfeited debt matches, since forfeited debt no longer holds it", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      forfeited: [debtOnClassInA],
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });

  it("lists an inline disable on an import check in a file whose authorised location is bound to an outside party, since a suppression does not report its outside party", () => {
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
    assert(importLocationsFile.outcome === "ok");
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
      extent: "lines",
    };

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [uuidLocationInIds],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInIds] })],
      measurements: createMeasuredFile({ file: idsAdapter.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: idsAdapter.value },
        ],
      }),
      stale: [creditedNothing(uuidLocationInIds)],
      unrecorded: [{ ...disableInIds, engine: WALKER }],
    });
  });

  it("lists an inline disable on an import check at a deviation's file, since the import it hides may be a named ban", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const disableInA: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "outside-import-past-a-boundary#import-or-require",
      file: fileA.value,
      line: 1,
      text: "// eslint-disable-next-line",
      reach: "one-check",
      extent: "lines",
    };
    const adapterDeviationInA = createAdapterDeviationInA({
      fileA: fileA.value,
      deviationsFile: deviationsFile.value,
    });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [adapterDeviationInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "outside-import-past-a-boundary#import-or-require", file: fileA.value },
        ],
      }),
      stale: [creditedNothing(adapterDeviationInA)],
      unrecorded: [{ ...disableInA, engine: WALKER }],
    });
  });

  it("lists a command-line option even where its run makes the kind coverable, since no record names a file it sits in", () => {
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const scriptRuleOff = createScriptRuleOff({ packageJson: packageJson.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [scriptRuleOff] })],
      measurements: NOTHING_MEASURED,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unrecorded: [{ ...scriptRuleOff, engine: WALKER }],
    });
  });

  it("lists an inline disable from an engine that runs no check it names, though a record on that check's symptom names its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [debtOnClassInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: createMeasuredFile({ file: fileA.value }),
      runs: [
        {
          engine: ESLINT,
          nativeExceptions: [disableInA],
          coverableKinds: ["inline-disable"],
          unprojectedFolders: [],
        },
      ],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      stale: [creditedNothing(debtOnClassInA)],
      unrecorded: [{ ...disableInA, engine: ESLINT }],
    });
  });

  it("keeps unrecorded native exceptions in the runs' order, then each run's own order", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const disableInA = createDisableInA({ fileA: fileA.value });
    const disableInB: BoundCheckException = { ...disableInA, file: fileB.value };
    const scriptRuleOff = createScriptRuleOff({ packageJson: packageJson.value });

    const answering = answerFindings({
      content: CATALOGUE_CONTENT,
      engines: CATALOGUE_ENGINES,
      records: [],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: NOTHING_MEASURED,
      runs: [
        {
          engine: ESLINT,
          nativeExceptions: [disableInB],
          coverableKinds: [],
          unprojectedFolders: [],
        },
        createInlineRun({
          nativeExceptions: [disableInA, scriptRuleOff],
        }),
      ],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "authored-class-or-this#class-syntax", file: fileB.value },
          { check: "authored-class-or-this#class-syntax", file: fileA.value },
        ],
      }),
      unrecorded: [
        { ...disableInB, engine: ESLINT },
        { ...disableInA, engine: WALKER },
        { ...scriptRuleOff, engine: WALKER },
      ],
    });
  });
});

const CLASS_HERITAGE = createCheck({
  name: "class-heritage",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-heritage.md",
});

const TWO_CHECKS_ON_NO_CLASS: SymptomCatalogue = {
  ...CATALOGUE,
  checks: [...CATALOGUE.checks, CLASS_HERITAGE],
};

const TWO_CHECKS_ON_NO_CLASS_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: TWO_CHECKS_ON_NO_CLASS }],
});

const TWO_CHECKS_ON_NO_CLASS_ENGINES = createCheckEngines({
  catalogues: [{ checks: [...HELD_CHECKS, { ...CLASS_HERITAGE, heldSymptom: { recipes: [] } }] }],
});

const createLocatedClassHeritageInA = (paths: {
  readonly fileA: RepoPath;
  readonly authorisedFile: RepoPath;
}): PlacedRecord => ({
  place: { file: paths.authorisedFile, index: 6 },
  record: {
    ...createClassLocationInA(paths),
    reach: { reaches: "one-check", check: CLASS_HERITAGE },
  },
});

const createHeritageFindingInA = (paths: { readonly fileA: RepoPath }): CheckFinding => ({
  ...createNoClassInA(paths),
  check: "authored-class-or-this#class-heritage",
});

const createHeritageDisableInA = (paths: { readonly fileA: RepoPath }): BoundCheckException => ({
  ...createDisableInA(paths),
  check: "authored-class-or-this#class-heritage",
});

describe("answerFindings, a finding or exception that names its check", () => {
  it("answers a finding by the record naming that check and not by the record naming the other check of its symptom", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const locatedClassHeritageInA = createLocatedClassHeritageInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const heritageFindingInA = createHeritageFindingInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassSyntaxInA, locatedClassHeritageInA],
      findings: [heritageFindingInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      answered: [
        {
          finding: heritageFindingInA,
          by: [locatedClassHeritageInA],
        },
      ],
      stale: [creditedNothing(locatedClassSyntaxInA)],
    });
  });

  it("does not answer a finding naming an unregistered check, even by a record on the whole symptom", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassInA = createLocatedClassInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const misnamedFindingInA: CheckFinding = {
      ...createNoClassInA({ fileA: fileA.value }),
      check: "authored-class-or-this#class-keyword",
    };

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassInA],
      findings: [misnamedFindingInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-keyword", file: fileA.value }],
      }),
      findings: [misnamedFindingInA],
      stale: [creditedNothing(locatedClassInA)],
    });
  });

  it("does not answer a finding naming a check that its engine does not run, by a record naming that check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const heritageByEslint = {
      ...createHeritageFindingInA({ fileA: fileA.value }),
      engine: ESLINT,
    };
    const locatedClassHeritageInA = createLocatedClassHeritageInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassHeritageInA],
      findings: [heritageByEslint],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: createMeasuredFile({ file: fileA.value }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-heritage", file: fileA.value }],
      }),
      findings: [heritageByEslint],
      stale: [creditedNothing(locatedClassHeritageInA)],
    });
  });

  it("covers an inline disable naming a check by the record naming that check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassHeritageInA = createLocatedClassHeritageInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const heritageDisableInA = createHeritageDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassHeritageInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: NOTHING_MEASURED,
      runs: [createInlineRun({ nativeExceptions: [heritageDisableInA] })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      held: [
        {
          exception: { ...heritageDisableInA, engine: WALKER },
          by: [locatedClassHeritageInA],
        },
      ],
    });
  });

  it("lists an inline disable naming a check when only a record naming another check exists", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const heritageDisableInA = createHeritageDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassSyntaxInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: createMeasuredFile({ file: fileA.value }),
      runs: [createInlineRun({ nativeExceptions: [heritageDisableInA] })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-heritage", file: fileA.value }],
      }),
      stale: [creditedNothing(locatedClassSyntaxInA)],
      unrecorded: [{ ...heritageDisableInA, engine: WALKER }],
    });
  });

  it("covers an inline disable naming no check by a record naming either check it could answer", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const locatedClassSyntaxInA = createLocatedClassSyntaxInA({
      fileA: fileA.value,
      authorisedFile: authorisedFile.value,
    });
    const disableInA = createDisableInA({ fileA: fileA.value });

    const answering = answerFindings({
      content: TWO_CHECKS_ON_NO_CLASS_CONTENT,
      engines: TWO_CHECKS_ON_NO_CLASS_ENGINES,
      records: [locatedClassSyntaxInA],
      findings: [],
      touched: NOTHING_TOUCHED,
      measurements: NOTHING_MEASURED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      held: [
        {
          exception: { ...disableInA, engine: WALKER },
          by: [locatedClassSyntaxInA],
        },
      ],
    });
  });
});

const ESLINT_ENGINE: Engine = { name: "eslint" };

const CLASS_IN_TYPES_CHECK: Check = {
  name: "class-in-types",
  symptom: AUTHORED_CLASS,
  page: "authored-class-or-this/class-in-types.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const IMPORT_IN_TYPES_CHECK: Check = {
  name: "import-in-types",
  symptom: OUTSIDE_IMPORT,
  page: "outside-import-past-a-boundary/import-in-types.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const MIXED_ENGINES: SymptomCatalogue = {
  ...CATALOGUE,
  checks: [...CATALOGUE.checks, CLASS_IN_TYPES_CHECK, IMPORT_IN_TYPES_CHECK],
};

const MIXED_CHECK_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: MIXED_ENGINES }],
});

const MIXED_CHECK_ENGINES = createCheckEngines({
  catalogues: [
    {
      checks: [
        ...HELD_CHECKS,
        { ...CLASS_IN_TYPES_CHECK, heldSymptom: { recipes: [] } },
        { ...IMPORT_IN_TYPES_CHECK, heldSymptom: { recipes: [ADAPTER_PER_OUTSIDE_PARTY] } },
      ],
    },
  ],
});

const createTracked = (paths: {
  readonly fileA: RepoPath;
  readonly fileB: RepoPath;
  readonly idsAdapter: RepoPath;
}): readonly RepoPath[] => [paths.fileA, paths.fileB, paths.idsAdapter];

const mapRecordToAnswering = (request: {
  readonly record: PlacedRecord;
  readonly measurements: readonly RunMeasurement[];
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
  readonly nestedRepositories: readonly RepoPath[];
}): Answering =>
  answerFindings({
    content: MIXED_CHECK_CONTENT,
    engines: MIXED_CHECK_ENGINES,
    records: [request.record],
    findings: [],
    touched: NOTHING_TOUCHED,
    runs: [],
    measurements: {
      runs: request.measurements,
      tracked: request.tracked,
      nestedRepositories: request.nestedRepositories,
      generated: [],
      excluded: request.excluded,
      fixtures: request.fixtures,
      vendored: request.vendored,
      vendoredEdits: { readers: [], files: [] },
    },
  });

const ESLINT_SELECTED_MEASURING_NOTHING: RunMeasurement = {
  engine: ESLINT,
  selected: [
    "authored-class-or-this#class-in-types",
    "outside-import-past-a-boundary#import-in-types",
  ],
  generatedReaders: [],
  inapplicable: [],
  measured: [],
};

describe("answerFindings, what the runs measured", () => {
  it("lists a record as stale once every check it reaches was measured at its file and credited nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const eslintMeasured: RunMeasurement = {
      engine: ESLINT,
      selected: ["authored-class-or-this#class-in-types"],
      generatedReaders: [],
      inapplicable: [],
      measured: [{ check: "authored-class-or-this#class-in-types", file: fileA.value }],
    };
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileA.value }), eslintMeasured],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(debtOnClassInA)],
    });
  });

  it("lists a carried record whose base entry could not be mapped as unjudged and, once its file was measured and it credited nothing, as stale too", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const unmappedAtBase: PlacedRecord = {
      ...createCarriedClassInA({ fileA: fileA.value, authorisedFile: authorisedFile.value }),
      record: {
        ...createClassLocationInA({ fileA: fileA.value }),
        holding: {
          binding: {},
          held: "carried",
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    };
    const eslintMeasured: RunMeasurement = {
      engine: ESLINT,
      selected: ["authored-class-or-this#class-in-types"],
      generatedReaders: [],
      inapplicable: [],
      measured: [{ check: "authored-class-or-this#class-in-types", file: fileA.value }],
    };

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: unmappedAtBase,
      measurements: [createWalkerRun({ file: fileA.value }), eslintMeasured],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(unmappedAtBase)],
      unjudged: [{ placed: unmappedAtBase, cause: "base-entry-unmapped" }],
    });
  });

  it("lists a record as unjudged for its file, not stale, when one check it reaches was measured and another, selected, was not", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: debtOnClassInA, cause: "file-not-measured" }],
    });
  });

  it("lists a record that reaches only a measured check as stale while an engine of another check measured nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassSyntaxInA = createDebtOnClassSyntaxInA({
      fileA: fileA.value,
      debtFile: debtFile.value,
    });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassSyntaxInA,
      measurements: [createWalkerRun({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(debtOnClassSyntaxInA)],
    });
  });

  it.each([
    { reached: "the one check it reaches does not apply", createDebt: createDebtOnClassSyntaxInA },
    { reached: "no check of its symptom applies", createDebt: createDebtOnClassInA },
  ])(
    "lists a record as unjudged for its file, not stale, when $reached to the file",
    ({ createDebt }) => {
      assert(areRepoPaths(ANSWERING_PATHS));
      const { fileA, fileB, idsAdapter, debtFile } = ANSWERING_PATHS;
      const placed = createDebt({ fileA, debtFile });
      const { measured, ...run } = createWalkerRun({ file: fileA });

      const answering = mapRecordToAnswering({
        nestedRepositories: [],
        tracked: createTracked({ fileA, fileB, idsAdapter }),
        excluded: [],
        fixtures: [],
        vendored: [],
        record: placed,
        measurements: [
          { ...run, measured: [], inapplicable: measured },
          {
            ...ESLINT_SELECTED_MEASURING_NOTHING,
            inapplicable: [{ check: "authored-class-or-this#class-in-types", file: fileA }],
          },
        ],
      });

      expect(answering).toEqual({
        ...NOTHING_ANSWERED,
        unjudged: [{ placed, cause: "file-not-measured" }],
      });
    },
  );

  it("lists whole-symptom debt as stale when a check that applies to its file measured it and found nothing, though another check doesn't apply there", () => {
    assert(areRepoPaths(ANSWERING_PATHS));
    const { fileA, fileB, idsAdapter, debtFile } = ANSWERING_PATHS;
    const debtOnClassInA = createDebtOnClassInA({ fileA, debtFile });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({ fileA, fileB, idsAdapter }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [
        createWalkerRun({ file: fileA }),
        {
          ...ESLINT_SELECTED_MEASURING_NOTHING,
          inapplicable: [{ check: "authored-class-or-this#class-in-types", file: fileA }],
        },
      ],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [creditedNothing(debtOnClassInA)],
    });
  });

  it("lists a record as unjudged for its file, not stale, when the engine of a check it reaches measured only other files", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassSyntaxInA = createDebtOnClassSyntaxInA({
      fileA: fileA.value,
      debtFile: debtFile.value,
    });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassSyntaxInA,
      measurements: [createWalkerRun({ file: fileB.value })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: debtOnClassSyntaxInA, cause: "file-not-measured" }],
    });
  });

  it("lists a debt record as unjudged for its check, not stale, when no run selected a check it reaches", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: debtOnClassInA, cause: "check-not-run" }],
    });
  });

  it("lists a carried location as unjudged for its check, not stale, when no run selected a check it reaches", () => {
    const paths = {
      fileA: FILE_A,
      fileB: FILE_B,
      idsAdapter: IDS_ADAPTER,
      authorisedFile: AUTHORISED_FILE,
    };
    assert(areRepoPaths(paths));
    const { fileA, fileB, idsAdapter, authorisedFile } = paths;
    const establishedClassInA = createEstablishedClassInA({ fileA, authorisedFile });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({ fileA, fileB, idsAdapter }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: establishedClassInA,
      measurements: [],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: establishedClassInA, cause: "check-not-run" }],
    });
  });

  it("lists a record as unjudged for its check, not stale, when one check it reaches was measured and another was not selected", () => {
    const paths = { fileA: FILE_A, fileB: FILE_B, idsAdapter: IDS_ADAPTER, debtFile: DEBT_FILE };
    assert(areRepoPaths(paths));
    const { fileA, fileB, idsAdapter, debtFile } = paths;
    const debtOnClassInA = createDebtOnClassInA({ fileA, debtFile });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({ fileA, fileB, idsAdapter }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileA })],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: debtOnClassInA, cause: "check-not-run" }],
    });
  });

  it("lists a record as stale when its file is no longer in the tree, whatever the engines measured, since no run can measure a file that is gone", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileB.value],
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed: debtOnClassInA, reason: "file-gone" })],
    });
  });

  it("lists a record as stale when its file is excluded by the settings, which take it out of what is checked, though it is still in the repository", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileB.value],
      excluded: [fileA.value],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed: debtOnClassInA, reason: "file-excluded" })],
    });
  });

  it("lists a record as stale when a folder the settings exclude holds its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const src = createRepoPath("src");
    assert(src.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileB.value],
      excluded: [src.value],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed: debtOnClassInA, reason: "file-excluded" })],
    });
  });

  it("lists a record as stale when a fixture folder holds its file, as no check judges the test data there", () => {
    const fixtureFile = createRepoPath("src/fixtures/class-in-a.ts");
    assert(fixtureFile.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInFixture = createDebtOnClassInA({
      fileA: fixtureFile.value,
      debtFile: debtFile.value,
    });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileB.value],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
      record: debtOnClassInFixture,
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed: debtOnClassInFixture, reason: "file-fixture" })],
    });
  });

  it("lists a record as stale when a folder declared vendored holds its file", () => {
    const vendoredFile = createRepoPath("vendor/sdk/class-in-a.ts");
    assert(vendoredFile.outcome === "ok");
    const sdk = createRepoPath("vendor/sdk");
    assert(sdk.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnVendoredClass = createDebtOnClassInA({
      fileA: vendoredFile.value,
      debtFile: debtFile.value,
    });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileB.value],
      excluded: [],
      fixtures: [],
      vendored: [{ folder: sdk.value, outsideParty: "acme", version: "2.1.0" }],
      record: debtOnVendoredClass,
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed: debtOnVendoredClass, reason: "file-vendored" })],
    });
  });

  it("leaves a record unjudged on a vendored path nobody edited, when every check it reaches reads vendored", () => {
    const paths = {
      folder: "vendor/sdk",
      removed: "vendor/sdk/class-in-a.ts",
      debtFile: DEBT_FILE,
    };
    assert(areRepoPaths(paths));
    const placed = createDebtOnClassInA({ fileA: paths.removed, debtFile: paths.debtFile });
    const walker = createWalkerRun({ file: paths.removed });

    const answering = answerFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [placed],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [walker, ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: [],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
        vendored: [{ folder: paths.folder, outsideParty: "acme", version: "2.1.0" }],
        vendoredEdits: {
          readers: [...walker.selected, ...ESLINT_SELECTED_MEASURING_NOTHING.selected],
          files: [],
        },
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed, cause: "file-not-measured" }],
    });
  });

  it("lists a record as stale when generated holds its file and every check it reaches reads generated", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const placed = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const walker = createWalkerRun({ file: fileB.value });

    const answering = answerFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [placed],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [
          { ...walker, generatedReaders: walker.selected },
          {
            ...ESLINT_SELECTED_MEASURING_NOTHING,
            generatedReaders: ["authored-class-or-this#class-in-types"],
            inapplicable: [],
          },
        ],
        tracked: [fileA.value, fileB.value],
        nestedRepositories: [],
        generated: [{ files: [FILE_A], outsideParty: "openapi" }],
        excluded: [],
        fixtures: [],
        vendored: [],
        vendoredEdits: { readers: [], files: [] },
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [staleFor({ placed, reason: "file-generated" })],
    });
  });

  it("leaves a record on a generated file unjudged when a check it reaches does not read generated", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const placed = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
    const walker = createWalkerRun({ file: fileB.value });

    const answering = answerFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [placed],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        runs: [{ ...walker, generatedReaders: walker.selected }, ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: [fileA.value, fileB.value],
        nestedRepositories: [],
        generated: [{ files: [FILE_A], outsideParty: "openapi" }],
        excluded: [],
        fixtures: [],
        vendored: [],
        vendoredEdits: { readers: [], files: [] },
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed, cause: "file-not-measured" }],
    });
  });

  it("lists a record as stale when its file is in a folder that holds its own hone.config.json", () => {
    const webFile = createRepoPath(WEB_FILE);
    assert(webFile.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const answering = mapRecordToAnswering({
      nestedRepositories: [packagesWeb.value],
      tracked: [fileB.value],
      excluded: [],
      fixtures: [],
      vendored: [],
      record: createDebtOnClassInA({ fileA: webFile.value, debtFile: debtFile.value }),
      measurements: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [
        staleFor({
          placed: createDebtOnClassInA({ fileA: webFile.value, debtFile: debtFile.value }),
          reason: "file-in-nested-repository",
        }),
      ],
    });
  });

  it("forfeits no debt on a touched file in a folder that holds its own hone.config.json, and lists it as stale", () => {
    const webFile = createRepoPath(WEB_FILE);
    assert(webFile.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const answering = answerFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [createDebtOnClassInA({ fileA: webFile.value, debtFile: debtFile.value })],
      findings: [],
      touched: createFileATouched({ fileA: webFile.value }),
      runs: [],
      measurements: {
        runs: [createWalkerRun({ file: fileB.value }), ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: [fileB.value],
        nestedRepositories: [packagesWeb.value],
        generated: [],
        excluded: [],
        fixtures: [],
        vendored: [],
        vendoredEdits: { readers: [], files: [] },
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      stale: [
        staleFor({
          placed: createDebtOnClassInA({ fileA: webFile.value, debtFile: debtFile.value }),
          reason: "file-in-nested-repository",
        }),
      ],
    });
  });

  it("lists a record as unjudged for its file, not stale, when its file is in the tree and a check it reaches was not measured there", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: [fileA.value],
      excluded: [],
      fixtures: [],
      vendored: [],
      record: debtOnClassInA,
      measurements: [createWalkerRun({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: debtOnClassInA, cause: "file-not-measured" }],
    });
  });

  it("lists a deviation on an imported-party symptom as unjudged for its file, not stale, when an engine of a check it reaches measured nothing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const adapterDeviationInA = createAdapterDeviationInA({
      fileA: fileA.value,
      deviationsFile: deviationsFile.value,
    });

    const answering = mapRecordToAnswering({
      nestedRepositories: [],
      tracked: createTracked({
        fileA: fileA.value,
        fileB: fileB.value,
        idsAdapter: idsAdapter.value,
      }),
      excluded: [],
      fixtures: [],
      vendored: [],
      record: adapterDeviationInA,
      measurements: [createWalkerRun({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [
        {
          placed: adapterDeviationInA,
          cause: "file-not-measured",
        },
      ],
    });
  });
});

it("retains touched debt and totals each check across the changed files when a finding comparison judges it", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const debtFile = createRepoPath(DEBT_FILE);
  assert(debtFile.outcome === "ok");
  const debtOnClassInA = createDebtOnClassInA({ fileA: fileA.value, debtFile: debtFile.value });
  const noClassInA = createNoClassInA({ fileA: fileA.value });
  const request = {
    content: CATALOGUE_CONTENT,
    engines: CATALOGUE_ENGINES,
    records: [debtOnClassInA],
    findings: [noClassInA],
    touched: createFileATouched({ fileA: fileA.value }),
    runs: [],
    measurements: NOTHING_MEASURED,
    readComparison: () => ({
      base: {
        measured: "yes",
        placements: [debtOnClassInA],
      },
      checks: [noClassInA.check],
      coverage: { kind: "scoped", pairs: [], inapplicable: [] },
      measured: [],
      landing: [],
      exceptions: [],
      projection: "current",
      changed: new Set([fileA.value]),
      renamed: new Map(),
    }),
  } satisfies Parameters<typeof answerCountedFindings>[0];

  const answered = answerCountedFindings(request);

  expect(answered).toEqual({
    ...NOTHING_ANSWERED,
    judged: "counted-debt",
    answered: [{ finding: noClassInA, by: [debtOnClassInA] }],
    checkTotals: [{ check: noClassInA.check, landing: 0, observed: 1, files: [fileA.value] }],
    debtFindingCounts: createFindingCounts({
      findings: [{ check: noClassInA.check, file: fileA.value }],
    }),
    debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
  });
});

it("holds a head debt count to what it answers when an outside-party location held only at head answers one of its three findings, with the check's total held at landing", () => {
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const paths = { ...ANSWERING_PATHS, importLocationsFile: IMPORT_LOCATIONS_FILE };
  assert(areRepoPaths(paths));
  const { idsAdapter, debtFile } = paths;
  const debt: Debt = {
    kind: "debt",
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
    file: idsAdapter,
    holding: { held: "stated" },
    findings: 2,
  };
  const head: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
  const located = createLocatedUuidInIds(paths);
  const uuid = {
    ...createUuidImportInIds(paths),
    specifics: { "outside-party": "uuid" },
  };
  const fs = { ...uuid, specifics: { "outside-party": "node:fs" } };
  const path = { ...uuid, specifics: { "outside-party": "node:path" } };
  const pair = { check: uuid.check, file: idsAdapter, ruleSet: TOOL_RULE_SET };

  const answering = answerCountedFindings({
    content: CATALOGUE_CONTENT,
    engines: CATALOGUE_ENGINES,
    records: [head, located],
    findings: [uuid, fs, path],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([idsAdapter]),
      landingRevision: landingCommit.value,
    },
    runs: [],
    measurements: { ...NOTHING_MEASURED, tracked: createTracked(paths) },
    readComparison: () => ({
      base: { measured: "yes", placements: [{ ...head, record: { ...debt, findings: 3 } }] },
      checks: [pair.check],
      coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
      measured: [pair],
      ...NO_DIRECTIVES,
      changed: new Set([idsAdapter]),
      renamed: new Map(),
    }),
  });

  expect(answering).toEqual({
    ...NOTHING_ANSWERED,
    judged: "counted-debt",
    answered: [
      { finding: uuid, by: [located] },
      { finding: fs, by: [head] },
      { finding: path, by: [head] },
    ],
    checkTotals: [{ check: pair.check, landing: 3, observed: 3, files: [idsAdapter] }],
    debtFindingCounts: createFindingCounts({ findings: [pair, pair] }),
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

it("keeps findings reached only by a proposed broader outside-party location in the debt count", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const idsAdapter = createRepoPath(IDS_ADAPTER);
  assert(idsAdapter.outcome === "ok");
  const importLocationsFile = createRepoPath(IMPORT_LOCATIONS_FILE);
  assert(importLocationsFile.outcome === "ok");
  const uuidImportInIds = createUuidImportInIds({ idsAdapter: idsAdapter.value });
  const fs = {
    ...uuidImportInIds,
    specifics: { "outside-party": "node:fs" },
  };
  const path = {
    ...uuidImportInIds,
    specifics: { "outside-party": "node:path" },
  };
  const location: AuthorisedLocation = {
    ...createClassLocationInA({ fileA: fileA.value }),
    file: idsAdapter.value,
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_OR_REQUIRE },
  };
  const locatedUuidInIds = createLocatedUuidInIds({
    idsAdapter: idsAdapter.value,
    importLocationsFile: importLocationsFile.value,
  });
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
  const content = CATALOGUE_CONTENT;
  const engines = CATALOGUE_ENGINES;
  const findings = [fs, path];

  const compared = filterFindingsForDebtComparison({
    content,
    engines,
    findings,
    answered: [
      { finding: fs, by: [fromLanding] },
      { finding: path, by: [fromHead] },
    ],
    landing: [fromLanding],
  });

  expect(compared).toEqual([path]);
});

it.each([
  {
    name: "head-only",
    over: (paths: {
      readonly fileA: RepoPath;
      readonly authorisedFile: RepoPath;
      readonly noClassInA: CheckFinding;
    }) => ({
      landing: [],
      answered: [{ finding: paths.noClassInA, by: [createLocatedClassInA(paths)] }],
    }),
  },
  {
    name: "removed",
    over: (paths: { readonly fileA: RepoPath; readonly authorisedFile: RepoPath }) => ({
      landing: [createLocatedClassInA(paths)],
      answered: [],
    }),
  },
  {
    name: "unjudged",
    over: (paths: {
      readonly fileA: RepoPath;
      readonly authorisedFile: RepoPath;
      readonly noClassInA: CheckFinding;
    }) => ({
      landing: [createCarriedClassInA(paths)],
      answered: [{ finding: paths.noClassInA, by: [createLocatedClassInA(paths)] }],
    }),
  },
] as const)("counts a $name allowance as debt", ({ over }) => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");
  const authorisedFile = createRepoPath(AUTHORISED_FILE);
  assert(authorisedFile.outcome === "ok");
  const noClassInA = createNoClassInA({ fileA: fileA.value });
  const { landing, answered } = over({
    fileA: fileA.value,
    authorisedFile: authorisedFile.value,
    noClassInA,
  });
  const findings = [noClassInA];
  const content = CATALOGUE_CONTENT;
  const engines = CATALOGUE_ENGINES;

  const compared = filterFindingsForDebtComparison({
    content,
    engines,
    findings,
    landing,
    answered,
  });

  expect(compared).toEqual([noClassInA]);
});

describe("answerFindings, debt counts", () => {
  const content = MIXED_CHECK_CONTENT;
  const engines = MIXED_CHECK_ENGINES;

  it("lists under stale a debt record whose count is above the findings it answers, with both counts, once every check it reaches was measured at its file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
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
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content,
      engines,
      records: [counted],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: createTracked({
          fileA: fileA.value,
          fileB: fileB.value,
          idsAdapter: idsAdapter.value,
        }),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [{ finding: noClassInA, by: [counted] }],
      stale: [{ ...MISCOUNTED, place: counted.place, debt, recorded: 3, answered: 1 }],
      debtCounts: [
        {
          place: counted.place,
          debt,
          answered: 1,
          checks: [{ check: CLASS_SYNTAX_ADDRESS, answered: 1 }],
        },
      ],
    });
  });

  it("lists under stale a whole-symptom debt that already answers more than it records while a check it reaches could not judge its file, and gives no count to write", () => {
    assert(areRepoPaths(ANSWERING_PATHS));
    const { fileA, fileB, idsAdapter, debtFile } = ANSWERING_PATHS;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: WHOLE_SYMPTOM,
      file: fileA,
      findings: 0,
      holding: { held: "stated" },
    };
    const placed: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
    const noClassInA = createNoClassInA({ fileA });

    const answering = answerFindings({
      content,
      engines,
      records: [placed],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA }), ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: createTracked({ fileA, fileB, idsAdapter }),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: CLASS_SYNTAX_ADDRESS, file: fileA }],
      }),
      answered: [{ finding: noClassInA, by: [placed] }],
      stale: [
        {
          reason: "miscounted",
          measured: "some-checks",
          place: placed.place,
          debt,
          recorded: 0,
          answered: 1,
        },
      ],
      debtCounts: [],
    });
  });

  it("judges the same over-count when the run compares counts against the landing", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const disableInA = createDisableInA({ fileA: fileA.value });
    const placed = { place: counted.place, debt };

    const answering = answerCountedFindings({
      content,
      engines,
      records: [counted],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [createInlineRun({ nativeExceptions: [disableInA] })],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: createTracked({
          fileA: fileA.value,
          fileB: fileB.value,
          idsAdapter: idsAdapter.value,
        }),
      },
      readComparison: () => ({
        base: { measured: "no", base: { state: "not-given" } },
        checks: [],
        coverage: { kind: "scoped", pairs: [], inapplicable: [] },
        measured: [],
        landing: [],
        exceptions: [],
        projection: "current",
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      judged: "counted-debt",
      checkTotals: [],
      held: [{ exception: { ...disableInA, engine: WALKER }, by: [counted] }],
      stale: [{ ...MISCOUNTED, ...placed, recorded: 2, answered: 1 }],
      debtCounts: [
        { ...placed, answered: 1, checks: [{ check: CLASS_SYNTAX_ADDRESS, answered: 1 }] },
      ],
      debtFindingCounts: createFindingCounts({ findings: [disableInA] }),
      debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
    });
  });

  it("counts every finding a debt answers beside a carried authorised location, so a count of all of them is not over-counted", () => {
    const paths = { ...ANSWERING_PATHS, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { fileA, debtFile, authorisedFile } = paths;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA,
      findings: 2,
      holding: { held: "stated" },
    };
    const counted: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
    const noClassInA = createNoClassInA({ fileA });
    const secondClass: CheckFinding = {
      ...noClassInA,
      anchor: { line: 12, column: 1 },
    };
    const carriedClassInA = createCarriedClassInA({
      fileA,
      authorisedFile,
    });

    const answering = answerFindings({
      content,
      engines,
      records: [carriedClassInA, counted],
      findings: [noClassInA, secondClass],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA })],
        tracked: createTracked(paths),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: carriedClassInA, cause: "base-not-measured" }],
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: "authored-class-or-this#class-syntax", file: fileA },
          { check: "authored-class-or-this#class-syntax", file: fileA },
        ],
      }),
      answered: [
        {
          finding: noClassInA,
          by: [carriedClassInA, counted],
        },
        { finding: secondClass, by: [carriedClassInA, counted] },
      ],
      debtCounts: [{ place: counted.place, debt, ...TWO_ANSWERED }],
    });
  });

  it("counts a debt that only a native exception other than an inline disable holds as answering no finding", () => {
    const paths = { ...ANSWERING_PATHS, eslintSuppressionsJson: "eslint-suppressions.json" };
    assert(areRepoPaths(paths));
    const { fileA, debtFile, eslintSuppressionsJson } = paths;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA,
      holding: { held: "stated" },
    };
    const uncounted: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };

    const answering = answerFindings({
      content,
      engines,
      records: [uncounted],
      findings: [],
      touched: NOTHING_TOUCHED,
      runs: [
        {
          engine: WALKER,
          nativeExceptions: [
            {
              ruleSet: "hone",
              kind: "suppression-entry",
              check: "authored-class-or-this#class-syntax",
              file: fileA,
              location: eslintSuppressionsJson,
            },
          ],
          coverableKinds: ["suppression-entry"],
          unprojectedFolders: [],
        },
      ],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA })],
        tracked: createTracked(paths),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtCounts: [
        {
          place: uncounted.place,
          debt,
          answered: 0,
          checks: [{ check: CLASS_SYNTAX_ADDRESS, answered: 0 }],
        },
      ],
    });
  });

  it("judges no count on a debt whose reached checks were not all measured at its file, so a whole-symptom debt is not over-counted by the checks that ran", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: StatedDebt = {
      ...createClassDebtInA({ fileA: fileA.value }),
      holding: { held: "stated" },
      findings: 3,
    };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content,
      engines,
      records: [counted],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value }), ESLINT_SELECTED_MEASURING_NOTHING],
        tracked: createTracked({
          fileA: fileA.value,
          fileB: fileB.value,
          idsAdapter: idsAdapter.value,
        }),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [{ finding: noClassInA, by: [counted] }],
    });
  });

  it("judges no count on a forfeited debt", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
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
      content,
      engines,
      records: [counted],
      findings: [],
      touched: createFileATouched({ fileA: fileA.value }),
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: createTracked({
          fileA: fileA.value,
          fileB: fileB.value,
          idsAdapter: idsAdapter.value,
        }),
      },
    });

    expect(answering).toEqual({ ...NOTHING_ANSWERED, forfeited: [counted] });
  });

  it("judges carried debt over-counted when measured findings fall below its count", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: Debt = {
      kind: "debt",
      symptom: AUTHORED_CLASS,
      reach: { reaches: "one-check", check: CLASS_SYNTAX },
      file: fileA.value,
      findings: 3,
      holding: { held: "carried", lacks: [], standing: { judgement: "established" } },
    };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const noClassInA = createNoClassInA({ fileA: fileA.value });

    const answering = answerFindings({
      content,
      engines,
      records: [counted],
      findings: [noClassInA],
      touched: NOTHING_TOUCHED,
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: createTracked({
          fileA: fileA.value,
          fileB: fileB.value,
          idsAdapter: idsAdapter.value,
        }),
      },
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({
        findings: [{ check: "authored-class-or-this#class-syntax", file: fileA.value }],
      }),
      answered: [{ finding: noClassInA, by: [counted] }],
      debtCounts: [
        {
          place: counted.place,
          debt,
          answered: 1,
          checks: [{ check: CLASS_SYNTAX_ADDRESS, answered: 1 }],
        },
      ],
      stale: [{ ...MISCOUNTED, place: counted.place, debt, answered: 1, recorded: 3 }],
    });
  });
});

const CLASS_SYNTAX_DEBT = {
  kind: "debt",
  symptom: AUTHORED_CLASS,
  reach: { reaches: "one-check", check: CLASS_SYNTAX },
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file" | "findings">;

describe("answerCountedFindings, a count just written", () => {
  it("finds a debt counted with every finding beside a carried authorised location neither over-counted nor increased, with nothing changed", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const paths = { ...ANSWERING_PATHS, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { fileA, debtFile, authorisedFile } = paths;
    const carried = createCarriedClassInA({
      fileA,
      authorisedFile,
    });
    const noClassInA = createNoClassInA({ fileA });
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
    const secondClass = { ...noClassInA, anchor: { line: 12, column: 1 } };
    const pair = { check: noClassInA.check, file: fileA, ruleSet: TOOL_RULE_SET };

    const answering = answerCountedFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [carried, counted],
      findings: [noClassInA, secondClass],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA]),
        landingRevision: landingCommit.value,
      },
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA })],
        tracked: createTracked(paths),
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [carried, counted] },
        checks: [pair.check],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        ...NO_DIRECTIVES,
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      unjudged: [{ placed: carried, cause: "base-not-measured" }],
      debtFindingCounts: createFindingCounts({ findings: [pair, pair] }),
      judged: "counted-debt",
      checkTotals: [],
      answered: [
        { finding: noClassInA, by: [carried, counted] },
        { finding: secondClass, by: [carried, counted] },
      ],
      debtCounts: [{ place: counted.place, debt, ...TWO_ANSWERED }],
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  });

  it("judges a debt recorded below what it answers miscounted, and observes for the comparison the same count it answers", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    assert(areRepoPaths(ANSWERING_PATHS));
    const { fileA, debtFile } = ANSWERING_PATHS;
    const noClassInA = createNoClassInA({ fileA });
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA, findings: 1 };
    const counted: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
    const secondClass = { ...noClassInA, anchor: { line: 12, column: 1 } };
    const pair = { check: noClassInA.check, file: fileA, ruleSet: TOOL_RULE_SET };

    const answering = answerCountedFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [counted],
      findings: [noClassInA, secondClass],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA]),
        landingRevision: landingCommit.value,
      },
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA })],
        tracked: createTracked(ANSWERING_PATHS),
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [counted] },
        checks: [pair.check],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        ...NO_DIRECTIVES,
        changed: new Set([fileA]),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      debtFindingCounts: createFindingCounts({ findings: [pair, pair] }),
      judged: "counted-debt",
      answered: [
        { finding: noClassInA, by: [counted] },
        { finding: secondClass, by: [counted] },
      ],
      stale: [{ ...MISCOUNTED, place: counted.place, debt, answered: 2, recorded: 1 }],
      debtCounts: [{ place: counted.place, debt, ...TWO_ANSWERED }],
      checkTotals: [{ check: pair.check, landing: 1, observed: 2, files: [fileA] }],
      debtComparison: {
        revision: landingCommit.value,
        issues: [{ kind: "increased", check: pair.check, files: [fileA], ceiling: 1, observed: 2 }],
      },
    });
  });

  it("leaves a pair whose landing held a file-wide directive the head no longer holds out of the check totals", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const noClassInA = createNoClassInA({ fileA: fileA.value });
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 2 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const landed: PlacedRecord = { ...counted, record: { ...debt, findings: 1 } };
    const pair = { check: noClassInA.check, file: fileA.value, ruleSet: TOOL_RULE_SET };

    const answering = answerCountedFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [counted],
      findings: [noClassInA, { ...noClassInA, anchor: { line: 12, column: 1 } }],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA.value]),
        landingRevision: landingCommit.value,
      },
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: [fileA.value],
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [landed] },
        checks: [pair.check],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        ...NO_DIRECTIVES,
        landing: [{ ...pair, landing: "file-wide" }],
        changed: new Set([fileA.value]),
        renamed: new Map(),
      }),
    });

    expect({
      checkTotals: answering.checkTotals,
      debtComparison: answering.debtComparison,
    }).toEqual({
      checkTotals: [],
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  });

  it("omits the team pair from totals when a file-wide directive held at landing is removed", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const ruleSet = { name: name.value };
    const symptom = { ...AUTHORED_CLASS, ruleSet };
    const noClassInA = { ...createNoClassInA({ fileA: fileA.value }), ruleSet };
    const debt: StatedDebt = {
      ...CLASS_SYNTAX_DEBT,
      file: fileA.value,
      symptom,
      reach: { reaches: "one-check", check: { ...CLASS_SYNTAX, symptom } },
      findings: 1,
    };
    const landed = { place: { file: debtFile.value, index: 0 }, record: debt };
    const pair = { check: noClassInA.check, file: fileA.value, ruleSet };

    const { checkTotals, debtComparison } = answerCountedFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [],
      findings: [noClassInA, { ...noClassInA, anchor: { line: 12, column: 1 } }],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA.value]),
        landingRevision: landingCommit.value,
      },
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA.value })],
        tracked: [fileA.value],
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [landed] },
        checks: [pair.check],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        ...NO_DIRECTIVES,
        landing: [{ ...pair, landing: "file-wide" }],
        changed: new Set([fileA.value]),
        renamed: new Map(),
      }),
    });

    expect({ checkTotals, debtComparison }).toEqual({
      checkTotals: [],
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  });

  it("holds a head debt count to the count it answers at head, which a location added at head pays, not to the landing-filtered count", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const paths = { ...ANSWERING_PATHS, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { fileA, debtFile, authorisedFile } = paths;
    const noClassInA = createNoClassInA({ fileA });
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA, findings: 0 };
    const counted: PlacedRecord = { place: { file: debtFile, index: 0 }, record: debt };
    const landed: PlacedRecord = { ...counted, record: { ...debt, findings: 2 } };
    const secondClass: CheckFinding = { ...noClassInA, anchor: { line: 12, column: 1 } };
    const pair = { check: noClassInA.check, file: fileA, ruleSet: TOOL_RULE_SET };
    const locatedClassInA = createLocatedClassInA({
      fileA,
      authorisedFile,
    });

    const answering = answerCountedFindings({
      content: MIXED_CHECK_CONTENT,
      engines: MIXED_CHECK_ENGINES,
      records: [counted, locatedClassInA],
      findings: [noClassInA, secondClass],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set(),
        landingRevision: landingCommit.value,
      },
      runs: [],
      measurements: {
        ...NOTHING_MEASURED,
        runs: [createWalkerRun({ file: fileA })],
        tracked: createTracked(paths),
      },
      readComparison: () => ({
        base: { measured: "yes", placements: [landed] },
        checks: [pair.check],
        coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
        measured: [pair],
        ...NO_DIRECTIVES,
        changed: new Set(),
        renamed: new Map(),
      }),
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      judged: "counted-debt",
      answered: [
        { finding: noClassInA, by: [locatedClassInA] },
        { finding: secondClass, by: [locatedClassInA] },
      ],
      paid: [{ debt: counted, answeredBy: [locatedClassInA] }],
      checkTotals: [],
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  });
});

const INCREASED_TO_TWO = {
  kind: "increased",
  check: CLASS_SYNTAX_ADDRESS,
  files: [FILE_A],
  ceiling: 1,
  observed: 2,
};

const createHeldFileAnswering = (request: {
  readonly fileA: RepoPath;
  readonly fileB: RepoPath;
  readonly idsAdapter: RepoPath;
  readonly debtFile: RepoPath;
  readonly landing: Commit;
  readonly exceptions: readonly BoundCheckException[];
  readonly findings: readonly CheckFinding[];
  readonly answer: typeof answerCountedFindings;
}) => {
  const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: request.fileA, findings: 1 };
  const counted: PlacedRecord = { place: { file: request.debtFile, index: 0 }, record: debt };
  const pair = {
    check: CLASS_SYNTAX_ADDRESS,
    file: request.fileA,
    ruleSet: TOOL_RULE_SET,
  } as const;
  return request.answer({
    content: MIXED_CHECK_CONTENT,
    engines: MIXED_CHECK_ENGINES,
    records: [counted],
    findings: request.findings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([request.fileA]),
      landingRevision: request.landing,
    },
    runs: [createInlineRun({ nativeExceptions: request.exceptions })],
    measurements: {
      runs: [createWalkerRun({ file: request.fileA })],
      tracked: createTracked({
        fileA: request.fileA,
        fileB: request.fileB,
        idsAdapter: request.idsAdapter,
      }),
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    },
    readComparison: () => ({
      base: { measured: "yes", placements: [counted] },
      checks: [pair.check],
      coverage: { kind: "scoped", pairs: [pair], inapplicable: [] },
      measured: [pair],
      landing: [],
      exceptions: request.exceptions,
      projection: "current",
      changed: new Set([request.fileA]),
      renamed: new Map(),
    }),
  });
};

describe("answerCountedFindings, debt holding an inline exception on a touched file", () => {
  it("counts each inline exception as one finding, holding the file to it after a neutral edit", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const exceptions = [createDisableInA({ fileA: fileA.value })];

    const answering = createHeldFileAnswering({
      fileA: fileA.value,
      fileB: fileB.value,
      idsAdapter: idsAdapter.value,
      debtFile: debtFile.value,
      landing: landingCommit.value,
      exceptions,
      findings: [],
      answer: answerCountedFindings,
    });

    expect(answering.debtComparison.issues).toEqual([]);
  });

  it("counts each inline exception as one finding, holding the file to it after a second inline exception", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = createDisableInA({ fileA: fileA.value });
    const exceptions = [held, { ...held, line: 9 }];

    const answering = createHeldFileAnswering({
      fileA: fileA.value,
      fileB: fileB.value,
      idsAdapter: idsAdapter.value,
      debtFile: debtFile.value,
      landing: landingCommit.value,
      exceptions,
      findings: [],
      answer: answerCountedFindings,
    });

    expect(answering.debtComparison.issues).toEqual([INCREASED_TO_TWO]);
  });

  it("counts each inline exception as one finding, holding the file to it after a finding", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const exceptions = [createDisableInA({ fileA: fileA.value })];
    const findings = [createNoClassInA({ fileA: fileA.value })];

    const answering = createHeldFileAnswering({
      fileA: fileA.value,
      fileB: fileB.value,
      idsAdapter: idsAdapter.value,
      debtFile: debtFile.value,
      landing: landingCommit.value,
      exceptions,
      findings,
      answer: answerCountedFindings,
    });

    expect(answering.debtComparison.issues).toEqual([INCREASED_TO_TWO]);
  });
});

describe("createCountedChecksAnswerer, a run that counts some checks", () => {
  it("holds the debt of a counted check to its count", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = createDisableInA({ fileA: fileA.value });
    const second = { ...held, line: 9 };
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 1 };
    const counted: PlacedRecord = { place: { file: debtFile.value, index: 0 }, record: debt };
    const answer = createCountedChecksAnswerer({
      counted: { checks: new Set([CLASS_SYNTAX_ADDRESS]), symptoms: new Set() },
    });

    const answering = createHeldFileAnswering({
      fileA: fileA.value,
      fileB: fileB.value,
      idsAdapter: idsAdapter.value,
      debtFile: debtFile.value,
      landing: landingCommit.value,
      exceptions: [held, second],
      findings: [],
      answer,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      judged: "counted-debt",
      held: [
        { exception: { ...held, engine: WALKER }, by: [counted] },
        { exception: { ...second, engine: WALKER }, by: [counted] },
      ],
      checkTotals: [{ check: CLASS_SYNTAX_ADDRESS, landing: 1, observed: 2, files: [fileA.value] }],
      stale: [{ ...MISCOUNTED, place: counted.place, debt, answered: 2, recorded: 1 }],
      debtCounts: [
        {
          place: counted.place,
          debt,
          answered: 2,
          checks: [{ check: CLASS_SYNTAX_ADDRESS, answered: 2 }],
        },
      ],
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: CLASS_SYNTAX_ADDRESS, file: fileA.value },
          { check: CLASS_SYNTAX_ADDRESS, file: fileA.value },
        ],
      }),
      debtComparison: { revision: landingCommit.value, issues: [INCREASED_TO_TWO] },
    });
  });

  it("forfeits the debt of a check that pays on touch, and drops its totals and comparison issues", () => {
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const idsAdapter = createRepoPath(IDS_ADAPTER);
    assert(idsAdapter.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = createDisableInA({ fileA: fileA.value });
    const second = { ...held, line: 9 };
    const debt: StatedDebt = { ...CLASS_SYNTAX_DEBT, file: fileA.value, findings: 1 };
    const answer = createCountedChecksAnswerer({
      counted: { checks: new Set(["loop-keyword#for-of"]), symptoms: new Set(["loop-keyword"]) },
    });

    const answering = createHeldFileAnswering({
      fileA: fileA.value,
      fileB: fileB.value,
      idsAdapter: idsAdapter.value,
      debtFile: debtFile.value,
      landing: landingCommit.value,
      exceptions: [held, second],
      findings: [],
      answer,
    });

    expect(answering).toEqual({
      ...NOTHING_ANSWERED,
      judged: "counted-debt",
      forfeited: [{ place: { file: debtFile.value, index: 0 }, record: debt }],
      unrecorded: [
        { ...held, engine: WALKER },
        { ...second, engine: WALKER },
      ],
      checkTotals: [],
      debtFindingCounts: createFindingCounts({
        findings: [
          { check: CLASS_SYNTAX_ADDRESS, file: fileA.value },
          { check: CLASS_SYNTAX_ADDRESS, file: fileA.value },
        ],
      }),
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  });
});
