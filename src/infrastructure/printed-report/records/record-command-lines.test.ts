import { assert, describe, expect, it } from "vitest";

import type {
  AuthoriseOutcome,
  EvidenceRepointing,
} from "../../../application/ports/authorising.ts";
import type { Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../../domain/records/answering/answering.ts";
import type {
  Debt,
  StatedDebt,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  mapAuthoriseOutcomeToLines,
  debtOutcomeLine,
  movedRecordLine,
  projectNextLine,
  prunedDebtLine,
  prunedRecordLine,
  recountedDebtLine,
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
        name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
        title: "Needs the current time, a random value, a new id or an outside ordering",
        standing: "accepted",
        owes: [
          {
            kind: "principle",
            principle: {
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
            name: "ports-declared-inside",
            title: "Ports declared inside",
            principle: {
              name: "external-behaviour-sits-at-a-boundary",
              title: "External behaviour sits at a boundary",
            },
            standing: "accepted",
          },
        },
        {
          kind: "rule",
          rule: {
            name: "written-out-answers",
            title: "Written-out answers",
            principle: { name: "tests-are-ours", title: "Tests are ours" },
            standing: "accepted",
          },
        },
      ],
    },
    {
      case: {
        name: "does-one-job",
        title: "Does one job",
        standing: "accepted",
        owes: [
          {
            kind: "principle",
            principle: { name: "one-place-decides", title: "One place decides" },
          },
        ],
      },
      points: [
        {
          kind: "rule",
          rule: {
            name: "doer-or-orchestrator",
            title: "Doer or orchestrator",
            principle: { name: "one-place-decides", title: "One place decides" },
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

const FILE = "src/orders/charge-order.ts";

const RECORDS_FILE = "hone-records/debt/date-used-directly.json";

const SITE = { ruleSet: "hone", address: "date-used-directly#clock-sources" } as const;

const OUTCOME_LINES = [
  [
    { ...SITE, effect: "recorded", findings: 1 },
    "date-used-directly#clock-sources recorded src/orders/charge-order.ts",
  ],
  [
    { ...SITE, ruleSet: { name: ruleSetNameOf("acme") }, effect: "recorded", findings: 1 },
    "acme/date-used-directly#clock-sources recorded src/orders/charge-order.ts",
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
] as const;

const DEBT = {
  kind: "debt",
  symptom: DATE_USED_DIRECTLY,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file">;

const SRC = "pkg/src";

const PKG = "pkg";

const ORDERS = "src/orders";

const CLAIMED_TYPE_JSON = "hone-records/debt/claimed-type.json";

const CART_TS = "src/cart/cart.ts";

const AUTHORISED_LOCATIONS = "hone-records/authorised-locations";

describe("the lines hone record-debt prints", () => {
  it("names the lint config folder and the nested Hone settings in a debt refusal", () => {
    const paths = everyOk({ entries: [FILE, SRC, PKG] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, src, pkg] = paths.value;

    const line = debtOutcomeLine({
      outcome: {
        ...SITE,
        file,
        effect: "nested-configuration",
        mechanism: "eslint",
        folder: src,
        selectionFolder: pkg,
      },
    });
    expect(line).toContain("nested-configuration");
    expect(line).toContain("eslint configuration in pkg/src");
    expect(line).toContain("pkg holds its own hone.config.json");
  });

  it.each(OUTCOME_LINES)("prints %j as one line", (outcome, line) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const printed = debtOutcomeLine({ outcome: { ...outcome, file: file.value } });

    expect(printed).toBe(line);
  });

  it("prints debt already recorded as one line naming the records file that holds it", () => {
    const paths = everyOk({ entries: [FILE, RECORDS_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, recordsFile] = paths.value;

    const printed = debtOutcomeLine({
      outcome: { ...SITE, file, effect: "already-recorded", heldIn: recordsFile },
    });

    expect(printed).toBe(
      "date-used-directly#clock-sources already-recorded src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds debt on this symptom and file; the check says why it does not answer",
    );
  });

  it("prints debt left under --leave as one line naming the folder", () => {
    const paths = everyOk({ entries: [FILE, ORDERS] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, orders] = paths.value;

    const printed = debtOutcomeLine({ outcome: { ...SITE, file, effect: "left", under: orders } });

    expect(printed).toBe(
      "date-used-directly#clock-sources left src/orders/charge-order.ts: under --leave src/orders; record it as an authorised location with a why chain, or fix it",
    );
  });
});

describe("the line hone record-debt prints for a record it repointed", () => {
  it("names the record's place and the path git moved its file to", () => {
    const paths = everyOk({
      entries: [CLAIMED_TYPE_JSON, CART_TS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [claimedTypeJson, cartTs] = paths.value;

    const recordLine = movedRecordLine({
      moved: {
        place: { file: claimedTypeJson, index: 1 },
        file: cartTs,
      },
    });

    expect(recordLine).toBe(
      "hone-records/debt/claimed-type.json records[1] repointed to src/cart/cart.ts",
    );
  });
});

describe("the line hone record-debt prints after the debt it recorded", () => {
  it("names the command that puts the recorded debt into effect", () => {
    const nextLine = projectNextLine({ projectCommand: "node hone.ts project --repo ." });

    expect(nextLine).toBe("run node hone.ts project --repo . to put the recorded debt into effect");
  });
});

describe("the line hone prune-debt prints for a recounted debt", () => {
  it.each<{ readonly findings: number; readonly expected: string }>([
    { findings: 1, expected: "date-used-directly counted src/orders/charge-order.ts: 1 finding" },
    { findings: 2, expected: "date-used-directly counted src/orders/charge-order.ts: 2 findings" },
  ])(
    "names the debt, its file and the count of $findings it now holds",
    ({ findings, expected }) => {
      const paths = everyOk({ entries: [RECORDS_FILE, FILE] as const, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const [recordsFile, file] = paths.value;
      const place = { file: recordsFile, index: 0 };
      const debt = { ...DEBT, file };

      const line = recountedDebtLine({ recounted: { place, debt, findings } });

      expect(line).toBe(expected);
    },
  );
});

describe("the lines hone prune-debt prints", () => {
  it("prints each debt it removed with the reason the report listed it for", () => {
    const paths = everyOk({ entries: [RECORDS_FILE, FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFile, file] = paths.value;
    const place = { file: recordsFile, index: 0 };
    const debt = { ...DEBT, file };

    const paid = prunedDebtLine({ pruned: { place, debt, reason: "paid" } });
    const credited = prunedDebtLine({ pruned: { place, debt, reason: "credited-nothing" } });
    const gone = prunedDebtLine({ pruned: { place, debt, reason: "file-gone" } });
    const excluded = prunedDebtLine({ pruned: { place, debt, reason: "file-excluded" } });
    const forfeited = prunedDebtLine({ pruned: { place, debt, reason: "forfeited" } });

    expect({ paid, credited, gone, excluded, forfeited }).toEqual({
      paid: "date-used-directly removed src/orders/charge-order.ts: paid",
      credited: "date-used-directly removed src/orders/charge-order.ts: stale",
      gone: "date-used-directly removed src/orders/charge-order.ts: stale, its file is no longer in the repository",
      excluded:
        "date-used-directly removed src/orders/charge-order.ts: stale, its file is excluded by the settings",
      forfeited: "date-used-directly removed src/orders/charge-order.ts: forfeited",
    });
  });

  it("names a team's pruned debt after its rule set", () => {
    const paths = everyOk({ entries: [RECORDS_FILE, FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFile, file] = paths.value;
    const place = { file: recordsFile, index: 0 };
    const debt = { ...DEBT, file };
    const teamDebt = {
      ...debt,
      symptom: { ...debt.symptom, ruleSet: { name: ruleSetNameOf("acme") } },
    };

    const debtLine = prunedDebtLine({ pruned: { place, debt: teamDebt, reason: "paid" } });

    expect(debtLine).toBe("acme/date-used-directly removed src/orders/charge-order.ts: paid");
  });

  it("prints a stale authorised location it removed as an authorised location, with the reason", () => {
    const dateUsedDirectlyJson = createRepoPath(
      "hone-records/authorised-locations/date-used-directly.json",
    );
    assert(dateUsedDirectlyJson.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const stale: StaleRecord = {
      placed: {
        place: {
          file: dateUsedDirectlyJson.value,
          index: 0,
        },
        record: {
          kind: "authorised-location",
          symptom: DATE_USED_DIRECTLY,
          reach: {
            reaches: "one-check",
            check: { name: "clock-sources", symptom: DATE_USED_DIRECTLY },
          },
          file: filePath.value,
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
  const AUTHORISE = { address: "claimed-type#cast-expressions" } as const;

  it("prints one line for a record it wrote", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "accepted", edit: { write: [], remove: [] } },
    };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file: file.value, outcome });

    expect(lines).toEqual(["claimed-type#cast-expressions authorised src/orders/charge-order.ts"]);
  });

  it("prints one line for a record already held, and where", () => {
    const paths = everyOk({ entries: [FILE, RECORDS_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: { judged: "already-held", heldIn: recordsFile },
    };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file, outcome });

    expect(lines).toEqual([
      "claimed-type#cast-expressions already-authorised src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds this record",
    ]);
  });

  it("prints one line for each reason it refused", () => {
    const paths = everyOk({
      entries: [FILE, AUTHORISED_LOCATIONS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, authorisedLocations] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "add",
      authorising: {
        judged: "refused",
        refusals: [
          { kind: "unknown-symptom", symptom: "no-such-symptom" },
          {
            kind: "not-a-records-name",
            folder: authorisedLocations,
            name: "Not A Name",
          },
        ],
      },
    };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file, outcome });

    expect(lines).toEqual([
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: unknown-symptom "no-such-symptom"',
      'claimed-type#cast-expressions refused src/orders/charge-order.ts: not-a-records-name hone-records/authorised-locations "Not A Name"',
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
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const outcome: AuthoriseOutcome = { intent: "repoint", repointing };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file: file.value, outcome });

    expect(lines).toEqual(expected);
  });

  it("prints a --repoint outcome that repointed the record", () => {
    const paths = everyOk({ entries: [FILE, RECORDS_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: {
        judged: "repointed",
        edit: { write: [], remove: [] },
        place: { file: recordsFile, index: 0 },
      },
    };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file, outcome });

    expect(lines).toEqual(["claimed-type#cast-expressions repointed src/orders/charge-order.ts"]);
  });

  it("prints a --repoint outcome whose record is already held, and where", () => {
    const paths = everyOk({ entries: [FILE, RECORDS_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, recordsFile] = paths.value;
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: { judged: "already-held", heldIn: recordsFile },
    };

    const lines = mapAuthoriseOutcomeToLines({ ...AUTHORISE, file, outcome });

    expect(lines).toEqual([
      "claimed-type#cast-expressions already-authorised src/orders/charge-order.ts: hone-records/debt/date-used-directly.json already holds this record",
    ]);
  });
});
