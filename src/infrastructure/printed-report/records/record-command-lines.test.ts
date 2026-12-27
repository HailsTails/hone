import { assert, describe, expect, it } from "vitest";

import type { AuthoriseOutcome } from "../../../application/ports/authorising.ts";
import type { Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../../domain/records/answering/answering.ts";
import type { DebtOutcome } from "../../../domain/records/debt/debt-effects.ts";
import type { StatedDebt, SymptomReach } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  mapAuthoriseOutcomeToLines,
  debtOutcomeLine,
  movedRecordLine,
  createProjectionUnwrittenLine,
  prunedDebtLine,
  prunedRecordLine,
  mapIncreasedToRecordDebtLine,
  mapRecountedToLine,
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
    | Omit<Extract<DebtOutcome, { readonly effect: "unrecordable" }>, "file">
  ),
  string,
])[] = [
  [
    { ...SITE, effect: "recorded", findings: 1 },
    "date-used-directly#clock-sources recorded src/orders/charge-order.ts",
  ],
  [
    { address: "unknown-symptom#nowhere", effect: "unrecordable", because: { kind: "no-check" } },
    expect.stringMatching(
      /^unknown-symptom#nowhere unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
  ],
  [
    { address: "clock#sources", effect: "unrecordable", because: { kind: "no-run" } },
    expect.stringMatching(/^clock#sources unrecordable src\/orders\/charge-order\.ts: .+/u),
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "ignore" } },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .*\bexclude\b.*\bhone\.config\.json\b/u,
    ),
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "inline-rule-config" } },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "suppression-entry" } },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
  ],
  [
    {
      ...SITE,
      effect: "unrecordable",
      because: { kind: "command-line-option", cause: { kind: "weakens-run" } },
    },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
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
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .*\beslint\b.*; .*\beslint\b.*"eslint --rule x:off \."/u,
    ),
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
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .*"time".*\beslint\b.*; .*\beslint\b/u,
    ),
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
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .*\beslint\b.*; .+/u,
    ),
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "config-override" } },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
  ],
  [
    { ...SITE, effect: "unrecordable", because: { kind: "inline-disable" } },
    expect.stringMatching(
      /^date-used-directly#clock-sources unrecordable src\/orders\/charge-order\.ts: .+/u,
    ),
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
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const folder = createRepoPath("pkg/src");
    assert(folder.outcome === "ok");
    const selectionFolder = createRepoPath("pkg");
    assert(selectionFolder.outcome === "ok");

    const line = debtOutcomeLine({
      outcome: {
        ...SITE,
        file: orderFile.value,
        effect: "nested-configuration",
        engine: "eslint",
        folder: folder.value,
        selectionFolder: selectionFolder.value,
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^date-used-directly#clock-sources nested-configuration src\/orders\/charge-order\.ts: .*\beslint\b.*\bpkg\/src\b.*\bpkg\b(?!\/).*\bhone\.config\.json\b.*\/issues\/72\b/u,
      ),
    );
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

    expect(outcomeLine).toEqual(line);
  });

  it("names the records file that already holds the debt on the symptom and file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");

    const outcomeLine = debtOutcomeLine({
      outcome: {
        ...SITE,
        file: orderFile.value,
        effect: "already-recorded",
        heldIn: recordsFile.value,
      },
    });

    expect(outcomeLine).toEqual(
      expect.stringMatching(
        /^date-used-directly#clock-sources already-recorded src\/orders\/charge-order\.ts: .*\bhone-records\/debt\/date-used-directly\.json\b.+/u,
      ),
    );
  });

  it("names the --leave folder a debt was left under", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const under = createRepoPath("src/orders");
    assert(under.outcome === "ok");

    const outcomeLine = debtOutcomeLine({
      outcome: { ...SITE, file: orderFile.value, effect: "left", under: under.value },
    });

    expect(outcomeLine).toEqual(
      expect.stringMatching(
        /^date-used-directly#clock-sources left src\/orders\/charge-order\.ts: .*--leave src\/orders\b(?!\/).+/u,
      ),
    );
  });
});

describe("why hone record-debt could not record a debt", () => {
  it("says something different for each cause", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const unrecordable = { ...SITE, file: orderFile.value, effect: "unrecordable" } as const;

    const noCheck = debtOutcomeLine({
      outcome: { ...unrecordable, because: { kind: "no-check" } },
    });
    const noRun = debtOutcomeLine({ outcome: { ...unrecordable, because: { kind: "no-run" } } });
    const ignored = debtOutcomeLine({ outcome: { ...unrecordable, because: { kind: "ignore" } } });
    const ruleConfig = debtOutcomeLine({
      outcome: { ...unrecordable, because: { kind: "inline-rule-config" } },
    });
    const suppression = debtOutcomeLine({
      outcome: { ...unrecordable, because: { kind: "suppression-entry" } },
    });
    const override = debtOutcomeLine({
      outcome: { ...unrecordable, because: { kind: "config-override" } },
    });
    const disable = debtOutcomeLine({
      outcome: { ...unrecordable, because: { kind: "inline-disable" } },
    });
    const scriptOption = debtOutcomeLine({
      outcome: {
        ...unrecordable,
        because: { kind: "command-line-option", cause: { kind: "weakens-run" } },
      },
    });

    const texts = [
      noCheck,
      noRun,
      ignored,
      ruleConfig,
      suppression,
      override,
      disable,
      scriptOption,
    ];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });
});

describe("the line hone record-debt prints for a record it repointed", () => {
  it("names the record's place and the path git moved its file to", () => {
    const recordsFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(recordsFile.outcome === "ok");
    const movedTo = createRepoPath("src/cart/cart.ts");
    assert(movedTo.outcome === "ok");

    const recordLine = movedRecordLine({
      moved: { place: { file: recordsFile.value, index: 1 }, file: movedTo.value },
    });

    expect(recordLine).toEqual(
      expect.stringMatching(
        /^hone-records\/debt\/claimed-type\.json records\[1\] repointed\b.*\bsrc\/cart\/cart\.ts$/u,
      ),
    );
  });
});

describe("the line both debt commands print when the projection fails after their records are written", () => {
  it("says the records are written and names the command that writes the projection", () => {
    const line = createProjectionUnwrittenLine({ projectCommand: "node hone.ts project --repo ." });

    expect(line).toEqual(expect.stringMatching(/\bnode hone\.ts project --repo \. ./u));
  });
});

describe("the line hone prune-debt prints for a recounted debt", () => {
  it.each([
    { findings: 1, expected: "date-used-directly counted src/orders/charge-order.ts: 1 finding" },
    { findings: 2, expected: "date-used-directly counted src/orders/charge-order.ts: 2 findings" },
  ] as const)(
    "names the debt, its file and the count of $findings it now holds",
    ({ findings, expected }) => {
      const orderFile = createRepoPath(ORDER_FILE);
      assert(orderFile.outcome === "ok");
      const recordsFile = createRepoPath(RECORDS_FILE);
      assert(recordsFile.outcome === "ok");
      const debt: StatedDebt = { ...DEBT, file: orderFile.value };
      const place = { file: recordsFile.value, index: 0 };

      const line = mapRecountedToLine({ recounted: { place, debt, findings } });

      expect(line).toBe(expected);
    },
  );

  it("names a written count's old count beside its new one", () => {
    const paths = { orderFile: ORDER_FILE, recordsFile: RECORDS_FILE };
    assert(areRepoPaths(paths));
    const { orderFile, recordsFile } = paths;
    const debt: StatedDebt = { ...DEBT, file: orderFile, findings: 0 };
    const place = { file: recordsFile, index: 0 };
    const recounted = { place, debt, findings: 1 };

    const line = mapRecountedToLine({ recounted });

    expect(line).toEqual(
      expect.stringMatching(
        /^date-used-directly recounted src\/orders\/charge-order\.ts: \D*\b0\b\D*\b1 finding$/u,
      ),
    );
  });

  it("names the whole-symptom debt, its file and each check whose counted debt replaces it, with its count", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const debt: StatedDebt = { ...DEBT, file: orderFile.value };
    const place = { file: recordsFile.value, index: 0 };
    const checks = [
      { check: "date-used-directly#clock-sources", findings: 2 },
      { check: "date-used-directly#date-parsing", findings: 1 },
    ] as const;

    const line = mapRecountedToLine({ recounted: { place, debt, checks } });

    expect(line).toEqual(
      expect.stringMatching(
        /^date-used-directly replaced .*\bsrc\/orders\/charge-order\.ts .*\bdate-used-directly#clock-sources 2 findings, date-used-directly#date-parsing 1 finding$/u,
      ),
    );
  });
});

describe("the lines hone prune-debt prints", () => {
  it.each([
    { reason: "paid", line: "date-used-directly removed src/orders/charge-order.ts: paid" },
    {
      reason: "credited-nothing",
      line: "date-used-directly removed src/orders/charge-order.ts: stale",
    },
    {
      reason: "file-gone",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .+/u,
      ),
    },
    {
      reason: "file-excluded",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .+/u,
      ),
    },
    {
      reason: "file-fixture",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .+/u,
      ),
    },
    {
      reason: "file-vendored",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .+/u,
      ),
    },
    {
      reason: "file-generated",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .+/u,
      ),
    },
    {
      reason: "file-in-nested-repository",
      line: expect.stringMatching(
        /^date-used-directly removed src\/orders\/charge-order\.ts: stale, .*\bhone\.config\.json\b/u,
      ),
    },
    {
      reason: "forfeited",
      line: "date-used-directly removed src/orders/charge-order.ts: forfeited",
    },
  ] as const)("prints a debt it removed as $reason with that reason", ({ reason, line }) => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const debt: StatedDebt = { ...DEBT, file: orderFile.value };
    const place = { file: recordsFile.value, index: 0 };

    const debtLine = prunedDebtLine({ pruned: { place, debt, reason } });

    expect(debtLine).toEqual(line);
  });

  it("says something different for each reason it removed a debt", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const debt: StatedDebt = { ...DEBT, file: orderFile.value };
    const place = { file: recordsFile.value, index: 0 };

    const paid = prunedDebtLine({ pruned: { place, debt, reason: "paid" } });
    const forfeited = prunedDebtLine({ pruned: { place, debt, reason: "forfeited" } });
    const unfound = prunedDebtLine({ pruned: { place, debt, reason: "credited-nothing" } });
    const gone = prunedDebtLine({ pruned: { place, debt, reason: "file-gone" } });
    const excluded = prunedDebtLine({ pruned: { place, debt, reason: "file-excluded" } });
    const fixture = prunedDebtLine({ pruned: { place, debt, reason: "file-fixture" } });
    const generated = prunedDebtLine({ pruned: { place, debt, reason: "file-generated" } });
    const nested = prunedDebtLine({ pruned: { place, debt, reason: "file-in-nested-repository" } });

    const texts = [paid, forfeited, unfound, gone, excluded, fixture, generated, nested];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });

  it("names a team's pruned debt after its rule set", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const debt: StatedDebt = { ...DEBT, file: orderFile.value };
    const place = { file: recordsFile.value, index: 0 };
    const teamDebt = {
      ...debt,
      symptom: { ...DEBT.symptom, ruleSet: { name: acmeRuleSet.value } },
    };

    const debtLine = prunedDebtLine({ pruned: { place, debt: teamDebt, reason: "paid" } });

    expect(debtLine).toBe("acme/date-used-directly removed src/orders/charge-order.ts: paid");
  });

  it("prints a stale authorised location it removed as an authorised location, with the reason", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const locationsFile = createRepoPath(
      "hone-records/authorised-locations/date-used-directly.json",
    );
    assert(locationsFile.outcome === "ok");
    const stale: StaleRecord = {
      placed: {
        place: { file: locationsFile.value, index: 0 },
        record: {
          kind: "authorised-location",
          symptom: DATE_USED_DIRECTLY,
          reach: {
            reaches: "one-check",
            check: { name: "clock-sources", symptom: DATE_USED_DIRECTLY },
          },
          file: orderFile.value,
          holding: {
            held: "carried",
            lacks: [],
            standing: { judgement: "established" },
            binding: {},
          },
        },
      },
      reason: "file-gone",
    };

    const line = prunedRecordLine({ stale });

    expect(line).toEqual(
      expect.stringMatching(
        /^date-used-directly#clock-sources authorised-location src\/orders\/charge-order\.ts carried removed: stale, .+/u,
      ),
    );
  });
});

describe("the lines hone authorise prints", () => {
  it("prints one line for a record it wrote", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "accepted", edit: { write: [], remove: [], removed: [] } },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual(["claimed-type#cast-expressions authorised src/orders/charge-order.ts"]);
  });

  it("prints a team's record it wrote under its rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "accepted", edit: { write: [], remove: [], removed: [] } },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: { name: acme.value }, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual([
      "acme/claimed-type#cast-expressions authorised src/orders/charge-order.ts",
    ]);
  });

  it("prints one line for a record already held, and where", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "already-held", heldIn: recordsFile.value },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^claimed-type#cast-expressions already-authorised src\/orders\/charge-order\.ts: .*\bhone-records\/debt\/date-used-directly\.json\b.+/u,
      ),
    ]);
  });

  it("prints one line for each reason it refused", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const folder = createRepoPath("hone-records/authorised-locations");
    assert(folder.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: {
        judged: "refused",
        refusals: [
          { kind: "unknown-symptom", symptom: "no-such-symptom" },
          {
            kind: "not-a-records-name",
            folder: folder.value,
            name: "Not A Name",
          },
        ],
      },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual([
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: unknown-symptom "no-such-symptom"',
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: not-a-records-name hone-records/authorised-locations "Not A Name"',
    ]);
  });

  it("prints a --repoint outcome of a record repointed to the file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: {
        judged: "repointed",
        edit: { write: [], remove: [], removed: [] },
        place: { file: recordsFile.value, index: 0 },
      },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual(["claimed-type#cast-expressions repointed src/orders/charge-order.ts"]);
  });

  it("prints a --repoint outcome of a record already held, and where", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: { judged: "already-held", heldIn: recordsFile.value },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile.value,
      outcome,
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^claimed-type#cast-expressions already-authorised src\/orders\/charge-order\.ts: .*\bhone-records\/debt\/date-used-directly\.json\b.+/u,
      ),
    ]);
  });

  it("prints each refusal of a record that may hold the location, at its place", () => {
    const paths = { orderFile: ORDER_FILE, recordsFile: RECORDS_FILE };
    assert(areRepoPaths(paths));
    const { orderFile, recordsFile } = paths;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: {
        judged: "held-refused",
        refused: [
          {
            place: { file: recordsFile, index: 4 },
            refusals: [
              { kind: "no-check-named", symptom: "claimed-type" },
              { kind: "scheme-party-stated", outsideParty: "node:" },
            ],
          },
        ],
      },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^claimed-type#cast-expressions refused src\/orders\/charge-order\.ts: .*date-used-directly\.json records\[4\] no-check-named claimed-type$/u,
      ),
      expect.stringMatching(
        /^claimed-type#cast-expressions refused src\/orders\/charge-order\.ts: .*date-used-directly\.json records\[4\] scheme-party-stated node:/u,
      ),
    ]);
  });

  it("prints the place of a held location carried from version 1, naming no field", () => {
    const paths = { orderFile: ORDER_FILE, recordsFile: RECORDS_FILE };
    assert(areRepoPaths(paths));
    const { orderFile, recordsFile } = paths;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: { judged: "held-carried", place: { file: recordsFile, index: 4 } },
    };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      file: orderFile,
      outcome,
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^claimed-type#cast-expressions refused src\/orders\/charge-order\.ts: hone-records\/debt\/date-used-directly\.json records\[4\] /u,
      ),
    ]);
  });

  it.each([
    [{ judged: "not-held" }, ["claimed-type#cast-expressions not-held src/orders/charge-order.ts"]],
    [
      {
        judged: "not-repointable",
        differing: [["case"], ["whyChain", "whys", 2, "because"]],
      },
      [
        expect.stringMatching(
          /^claimed-type#cast-expressions refused src\/orders\/charge-order\.ts: case\b.+/u,
        ),
        expect.stringMatching(
          /^claimed-type#cast-expressions refused src\/orders\/charge-order\.ts: whyChain\.whys\.2\.because\b.+/u,
        ),
      ],
    ],
    [
      { judged: "refused", refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }] },
      [
        'claimed-type#cast-expressions refused src/orders/charge-order.ts: unknown-symptom "no-such-symptom"',
      ],
    ],
  ] as const)("prints a --repoint outcome %o", (repointing, expected) => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const outcome: AuthoriseOutcome = { intent: "repoint", repointing };

    const lines = mapAuthoriseOutcomeToLines({
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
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

    expect(line).toEqual(
      expect.stringMatching(
        /^date-used-directly#clock-sources .*src\/orders\/charge-order\.ts\b\D*\b4\b\D*\b5\b\D*\b1\b.*; .*\bno-new-findings\b.+/u,
      ),
    );
  });
});
