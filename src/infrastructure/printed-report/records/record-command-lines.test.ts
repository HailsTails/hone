import { assert, describe, expect, it } from "vitest";

import type {
  AuthoriseOutcome,
  EvidenceRepointing,
} from "../../../application/ports/authorising.ts";
import type { Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../../domain/records/answering/answering.ts";
import type { DebtOutcome } from "../../../domain/records/debt/debt-effects.ts";
import type { PrunableDebt } from "../../../domain/records/debt/prunable-debt.ts";
import type { StatedDebt, SymptomReach } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  mapAuthoriseOutcomeToLines,
  debtOutcomeLine,
  movedRecordLine,
  createProjectionUnwrittenLine,
  prunedDebtLine,
  prunedRecordLine,
  mapIncreasedToRecordDebtLine,
  mapRecountedToLine,
  mapUnraisedToLine,
} from "./record-command-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: "hone",
  name: "date-used-directly",
  title: "Date used directly",
  seen: "Any use of `Date` outside the places that handle dates.",
  mayIndicate: [
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
        title: "Needs the current time, a random value, a new id or an outside ordering",
        standing: "accepted",
        owes: [
          {
            kind: "principle",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "external-behaviour-sits-at-a-boundary",
              title: "External behaviour sits at a boundary",
            },
          },
        ],
      },
      points: [
        {
          kind: "rule",
          rule: {
            ruleSet: TOOL_RULE_SET,
            name: "ports-declared-inside",
            title: "Ports declared inside",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "external-behaviour-sits-at-a-boundary",
              title: "External behaviour sits at a boundary",
            },
            standing: "accepted",
          },
        },
        {
          kind: "rule",
          rule: {
            ruleSet: TOOL_RULE_SET,
            name: "written-out-answers",
            title: "Written-out answers",
            principle: { ruleSet: TOOL_RULE_SET, name: "tests-are-ours", title: "Tests are ours" },
            standing: "accepted",
          },
        },
      ],
    },
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "does-one-job",
        title: "Does one job",
        standing: "accepted",
        owes: [
          {
            kind: "principle",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "one-place-decides",
              title: "One place decides",
            },
          },
        ],
      },
      points: [
        {
          kind: "rule",
          rule: {
            ruleSet: TOOL_RULE_SET,
            name: "doer-or-orchestrator",
            title: "Doer or orchestrator",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "one-place-decides",
              title: "One place decides",
            },
            standing: "accepted",
          },
        },
      ],
    },
  ],
  breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
  recipes: [
    {
      ruleSet: "hone",
      name: "world-values-through-a-port",
      title: "World values through a port",
      standing: "accepted",
      reason: { text: "the world reaches a unit through a port", standing: "accepted" },
    },
  ],
  correctUses: [
    {
      situation: "correct use",
      kind: {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "authorised-location",
      },
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const ORDER_FILE = "src/orders/charge-order.ts";

const RECORDS_FILE = "hone-records/debt/date-used-directly.json";

const SITE = { ruleSet: "hone", address: "date-used-directly#clock-sources" } as const;

const OUTCOME_LINES: readonly (readonly [
  (
    | Omit<Extract<DebtOutcome, { readonly effect: "recorded" }>, "file">
    | Omit<Extract<DebtOutcome, { readonly effect: "touched" }>, "file">
    | Omit<Extract<DebtOutcome, { readonly effect: "unrecordable" }>, "file">
  ),
  string,
])[] = [
  [
    { ...SITE, effect: "recorded", findings: 1 },
    "date-used-directly#clock-sources recorded src/orders/charge-order.ts",
  ],
  [
    { ...SITE, effect: "touched", of: "finding" },
    "date-used-directly#clock-sources touched src/orders/charge-order.ts: this change created or changed the file, so this run would forfeit debt on it; fix the finding there",
  ],
  [
    { ...SITE, effect: "touched", of: "native-exception" },
    "date-used-directly#clock-sources touched src/orders/charge-order.ts: this change created or changed the file, so this run would forfeit debt on it; fix what the comment hides, then remove the comment",
  ],
  [
    { address: "CD-99#nowhere", effect: "unrecordable", because: { kind: "no-check" } },
    "CD-99#nowhere unrecordable src/orders/charge-order.ts: the catalogue gives this finding no symptom or check to record debt against; fix the finding",
  ],
  [
    { address: "clock#sources", effect: "unrecordable", because: { kind: "no-run" } },
    "clock#sources unrecordable src/orders/charge-order.ts: the engine that reported this finding has no run result to record debt against",
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "ignore" } },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: an ESLint ignore leaves the file out of the team's lint run, which no record can hold; Hone's run checked the file and recorded what it found there as debt, so what is left is the ignore: remove it, or, if the file is generated or vendored and not yours to hold to the checks, list it in exclude in hone.config.json so Hone's setting and the team's ignore agree",
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "inline-rule-config" } },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: a comment that sets a rule's configuration changes what the rule checks, which no record can hold; remove the comment",
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "suppression-entry" } },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: an entry in the suppressions file hides a finding from the team's lint run, which no record can hold; Hone's run still finds it and records it as debt, so remove the entry from the suppressions file",
  ],
  [
    {
      ...SITE,
      effect: "unrecordable",
      because: { kind: "command-line-option", cause: { kind: "weakens-run" } },
    },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: a lint-script option weakens the script's whole run, so no record can cover it; remove it from the script",
  ],
  [
    {
      ...SITE,
      effect: "unrecordable",
      because: {
        kind: "command-line-option",
        cause: {
          kind: "after-another-command",
          command: "eslint",
          invocation: "eslint --rule x:off .",
        },
      },
    },
    'date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: eslint is not the first command of its script, so Hone cannot tell what the option does to the files under check; give eslint a script of its own, such as "eslint --rule x:off ."',
  ],
  [
    {
      ...SITE,
      effect: "unrecordable",
      because: {
        kind: "command-line-option",
        cause: { kind: "wrapped", command: "eslint", wrapper: "time" },
      },
    },
    'date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: "time" comes before eslint and is neither a package runner nor a NAME=value setting, so Hone cannot tell what the option does to the files under check; put only package runners and NAME=value settings before eslint',
  ],
  [
    {
      ...SITE,
      effect: "unrecordable",
      because: {
        kind: "command-line-option",
        cause: { kind: "unreadable", command: "eslint" },
      },
    },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: the script uses unreadable shell syntax, so Hone cannot read what the script passes to eslint or tell what that does to the files under check; rewrite the script without that form",
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "config-override" } },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: an override in the ESLint configuration turns the check down for this file, which no record can hold; where debt holds the check the projection already turns it off, so remove the override or narrow it to the files that need it",
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "inline-disable" } },
    "date-used-directly#clock-sources unrecordable src/orders/charge-order.ts: no record of this engine holds this comment; fix the code, or remove the comment",
  ],
];

const DEBT = {
  kind: "debt",
  symptom: DATE_USED_DIRECTLY,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file">;

describe("the lines hone record-debt prints", () => {
  it("names the lint config folder and the nested Hone settings in a debt refusal", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, "pkg/src", "pkg"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, folder, selectionFolder] = paths.value;

    const line = debtOutcomeLine({
      outcome: {
        ...SITE,
        file: orderFile,
        effect: "nested-configuration",
        mechanism: "eslint",
        folder,
        selectionFolder,
      },
    });

    expect(line).toContain("nested-configuration");
    expect(line).toContain("eslint configuration in pkg/src");
    expect(line).toContain("pkg holds its own hone.config.json");
  });

  it("prints a team's recorded outcome as one line under its rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const outcomeLine = debtOutcomeLine({
      outcome: {
        ...SITE,
        ruleSet: { name: acme.value },
        effect: "recorded",
        findings: 1,
        file: orderFile.value,
      },
    });

    expect(outcomeLine).toBe(
      "acme/date-used-directly#clock-sources recorded src/orders/charge-order.ts",
    );
  });

  it.each(OUTCOME_LINES)("prints %j as one line", (outcome, line) => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const outcomeLine = debtOutcomeLine({ outcome: { ...outcome, file: orderFile.value } });

    expect(outcomeLine).toBe(line);
  });

  it("names the records file that already holds the debt on the symptom and file", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;

    const outcomeLine = debtOutcomeLine({
      outcome: { ...SITE, file: orderFile, effect: "already-recorded", heldIn: recordsFile },
    });

    expect(outcomeLine).toBe(
      "date-used-directly#clock-sources already-recorded src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds debt on this symptom and file; the check says why it does not answer",
    );
  });

  it("names the --leave folder a debt was left under", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, "src/orders"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, under] = paths.value;

    const outcomeLine = debtOutcomeLine({
      outcome: { ...SITE, file: orderFile, effect: "left", under },
    });

    expect(outcomeLine).toBe(
      "date-used-directly#clock-sources left src/orders/charge-order.ts: under --leave src/orders; record it as an authorised location with a why chain, or fix it",
    );
  });
});

describe("the line hone record-debt prints for a record it repointed", () => {
  it("names the record's place and the path git moved its file to", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", "src/cart/cart.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, movedTo] = paths.value;

    const recordLine = movedRecordLine({
      moved: { place: { file: recordsFile, index: 1 }, file: movedTo },
    });

    expect(recordLine).toBe(
      "hone-records/debt/claimed-type.json records[1] repointed to src/cart/cart.ts",
    );
  });
});

describe("the line both debt commands print when the projection fails after their records are written", () => {
  it("says the records are written and names the command that writes the projection", () => {
    const line = createProjectionUnwrittenLine({ projectCommand: "node hone.ts project --repo ." });

    expect(line).toBe(
      "the records above are written, but writing the projection failed: run node hone.ts project --repo . once the failure below is fixed",
    );
  });
});

describe("the line hone prune-debt prints for a recounted debt", () => {
  it.each<{ readonly findings: number; readonly expected: string }>([
    { findings: 1, expected: "date-used-directly counted src/orders/charge-order.ts: 1 finding" },
    { findings: 2, expected: "date-used-directly counted src/orders/charge-order.ts: 2 findings" },
  ])(
    "names the debt, its file and the count of $findings it now holds",
    ({ findings, expected }) => {
      const paths = everyOk({
        entries: [ORDER_FILE, RECORDS_FILE] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [orderFile, recordsFile] = paths.value;
      const debt: StatedDebt = { ...DEBT, file: orderFile };
      const place = { file: recordsFile, index: 0 };

      const line = mapRecountedToLine({ recounted: { place, debt, findings } });

      expect(line).toBe(expected);
    },
  );

  it("names a count raised by the inline exceptions the debt holds, from its old count", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const debt: StatedDebt = { ...DEBT, file: orderFile };
    const place = { file: recordsFile, index: 0 };
    const recounted = { place, debt, findings: 1, raisedFrom: 0 };

    const line = mapRecountedToLine({ recounted });

    expect(line).toBe(
      "date-used-directly raised src/orders/charge-order.ts: from 0 to 1 finding on a file this change does not touch",
    );
  });

  it("names the whole-symptom debt, its file and each check whose counted debt replaces it, with its count", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const debt: StatedDebt = { ...DEBT, file: orderFile };
    const place = { file: recordsFile, index: 0 };
    const checks = [
      { check: "date-used-directly#clock-sources", findings: 2 },
      { check: "date-used-directly#date-parsing", findings: 1 },
    ] as const;

    const line = mapRecountedToLine({ recounted: { place, debt, checks } });

    expect(line).toBe(
      "date-used-directly replaced in src/orders/charge-order.ts by date-used-directly#clock-sources 2 findings, date-used-directly#date-parsing 1 finding",
    );
  });
});

describe("the lines hone prune-debt prints", () => {
  it.each<{ readonly reason: PrunableDebt["reason"]; readonly line: string }>([
    { reason: "paid", line: "date-used-directly removed src/orders/charge-order.ts: paid" },
    {
      reason: "credited-nothing",
      line: "date-used-directly removed src/orders/charge-order.ts: stale",
    },
    {
      reason: "file-gone",
      line: "date-used-directly removed src/orders/charge-order.ts: stale, its file is no longer in the repository",
    },
    {
      reason: "file-excluded",
      line: "date-used-directly removed src/orders/charge-order.ts: stale, its file is excluded by the settings",
    },
    {
      reason: "file-generated",
      line: "date-used-directly removed src/orders/charge-order.ts: stale, its file is declared generated",
    },
    {
      reason: "file-in-nested-repository",
      line: "date-used-directly removed src/orders/charge-order.ts: stale, its file is in a folder with its own hone.config.json",
    },
    {
      reason: "forfeited",
      line: "date-used-directly removed src/orders/charge-order.ts: forfeited",
    },
  ])("prints a debt it removed as $reason with that reason", ({ reason, line }) => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const debt: StatedDebt = { ...DEBT, file: orderFile };
    const place = { file: recordsFile, index: 0 };

    const debtLine = prunedDebtLine({ pruned: { place, debt, reason } });

    expect(debtLine).toBe(line);
  });

  it("names a team's pruned debt after its rule set", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const debt: StatedDebt = { ...DEBT, file: orderFile };
    const place = { file: recordsFile, index: 0 };
    const teamDebt = {
      ...debt,
      symptom: { ...DEBT.symptom, ruleSet: { name: acmeRuleSet.value } },
    };

    const debtLine = prunedDebtLine({ pruned: { place, debt: teamDebt, reason: "paid" } });

    expect(debtLine).toBe("acme/date-used-directly removed src/orders/charge-order.ts: paid");
  });

  it("prints a stale authorised location it removed as an authorised location, with the reason", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, "hone-records/authorised-locations/date-used-directly.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, locationsFile] = paths.value;
    const stale: StaleRecord = {
      placed: {
        place: { file: locationsFile, index: 0 },
        record: {
          kind: "authorised-location",
          symptom: DATE_USED_DIRECTLY,
          reach: {
            reaches: "one-check",
            check: { name: "clock-sources", symptom: DATE_USED_DIRECTLY },
          },
          file: orderFile,
          holding: {
            held: "carried",
            entry: {},
            lacks: [],
            standing: { judgement: "established" },
            binding: {},
          },
        },
      },
      reason: "file-gone",
    };

    const line = prunedRecordLine({ stale });

    expect(line).toBe(
      "date-used-directly#clock-sources authorised-location src/orders/charge-order.ts carried removed: stale, its file is no longer in the repository",
    );
  });
});

describe("the lines hone authorise prints", () => {
  it("prints one line for a record it wrote", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "accepted", edit: { write: [], remove: [] } },
    };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual(["claimed-type#cast-expressions authorised src/orders/charge-order.ts"]);
  });

  it("prints one line for a record already held, and where", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "already-held", heldIn: recordsFile },
    };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual([
      "claimed-type#cast-expressions already-authorised src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds this record",
    ]);
  });

  it("prints one line for each reason it refused", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, "hone-records/authorised-locations"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, folder] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: {
        judged: "refused",
        refusals: [
          { kind: "unknown-symptom", symptom: "no-such-symptom" },
          {
            kind: "not-a-records-name",
            folder,
            name: "Not A Name",
          },
        ],
      },
    };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual([
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: unknown-symptom "no-such-symptom"',
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: not-a-records-name hone-records/authorised-locations "Not A Name"',
    ]);
  });

  it("prints a --repoint outcome of a record repointed to the file", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: {
        judged: "repointed",
        edit: { write: [], remove: [] },
        place: { file: recordsFile, index: 0 },
      },
    };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual(["claimed-type#cast-expressions repointed src/orders/charge-order.ts"]);
  });

  it("prints a --repoint outcome of a record already held, and where", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: { judged: "already-held", heldIn: recordsFile },
    };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual([
      "claimed-type#cast-expressions already-authorised src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds this record",
    ]);
  });

  it.each<[EvidenceRepointing, readonly string[]]>([
    [{ judged: "not-held" }, ["claimed-type#cast-expressions not-held src/orders/charge-order.ts"]],
    [
      {
        judged: "not-repointable",
        differing: [["case"], ["whyChain", "whys", 2, "because"]],
      },
      [
        "claimed-type#cast-expressions refused src/orders/charge-order.ts: case differs",
        "claimed-type#cast-expressions refused src/orders/charge-order.ts: whyChain.whys.2.because differs",
      ],
    ],
    [
      { judged: "refused", refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }] },
      [
        'claimed-type#cast-expressions refused src/orders/charge-order.ts: unknown-symptom "no-such-symptom"',
      ],
    ],
  ])("prints a --repoint outcome %o", (repointing, expected) => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const outcome: AuthoriseOutcome = { intent: "repoint", repointing };

    const lines = mapAuthoriseOutcomeToLines({
      address: "claimed-type#cast-expressions",
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual(expected);
  });
});

describe("the line hone record-debt prints for a check that grew past landing", () => {
  it("gives the check's increased line and says no debt is recorded past the landing total", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const increased = {
      check: "date-used-directly#clock-sources",
      files: [orderFile.value],
      ceiling: 4,
      observed: 5,
    } as const;

    const line = mapIncreasedToRecordDebtLine({ increased });

    expect(line).toBe(
      "date-used-directly#clock-sources in src/orders/charge-order.ts: landing 4, observed 5; remove 1; under no-new-findings no debt is recorded past the landing total",
    );
  });
});

describe("the line both debt commands print for a count they leave", () => {
  it("names the count, what the run answers and that the change touches its file", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFile] = paths.value;
    const unraised = {
      place: { file: recordsFile, index: 0 },
      debt: { ...DEBT, file: orderFile },
      answered: 1,
      recorded: 0,
    };

    const line = mapUnraisedToLine({ unraised });

    expect(line).toBe(
      "date-used-directly left src/orders/charge-order.ts: counts 0, this run answers 1 with it; this change touches the file, so its findings are held to the landing count",
    );
  });
});
