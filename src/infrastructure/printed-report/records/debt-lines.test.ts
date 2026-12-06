import { assert, describe, expect, it } from "vitest";

import type { Recipe, Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../../domain/records/answering/answering.ts";
import type {
  PlacedRecord,
  StatedDebt,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { forfeitedLine, lackingBindingLine, paidLine, staleLine } from "./debt-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: {
        name: "gives-a-value-its-type",
        title: "Gives a value its type",
        standing: "accepted",
        owes: [
          {
            kind: "rule",
            rule: {
              name: "declared-not-asserted",
              title: "Declared, not asserted",
              principle: { name: "one-place-decides", title: "One place decides" },
              standing: "accepted",
            },
          },
        ],
      },
      situation: "or needs it narrower",
      points: [
        {
          kind: "rule",
          rule: {
            name: "declared-not-asserted",
            title: "Declared, not asserted",
            principle: { name: "one-place-decides", title: "One place decides" },
            standing: "accepted",
          },
        },
      ],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "authorised-location",
      },
      binds: [],
    },
  ],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: "hone",
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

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

const PRUNE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const LOCATION_FILE = "hone-records/authorised-locations/claimed-type.json";

const DEVIATION_FILE = "hone-records/deviations/world-values-through-a-port.json";

const PLACED_FILES = [DEBT_FILE, LOCATION_FILE, DEVIATION_FILE, WEBHOOK_FILE] as const;

const createPlacedRecords = (paths: readonly RepoPath[]) => {
  const [debtFile, locationFile, deviationFile, webhookFile] = paths;
  const debt: PlacedRecord = {
    place: { file: debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile,
      holding: { held: "stated" },
    },
  };

  const carriedDebt: PlacedRecord = {
    place: { file: debtFile, index: 1 },
    record: {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    },
  };

  const location: PlacedRecord = {
    place: { file: locationFile, index: 0 },
    record: {
      kind: "authorised-location",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: webhookFile,
      holding: {
        binding: {},
        held: "stated",
        owing: {
          matches: "not-the-catalogue",
          note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
        },
        whyChain: CAUSAL_WHY_CHAIN,
      },
    },
  };

  const deviation: PlacedRecord = {
    place: { file: deviationFile, index: 0 },
    record: {
      kind: "deviation",
      recipe: WORLD_VALUES_THROUGH_A_PORT,
      file: webhookFile,
      reasonFails: "Fails.",
      evidence: "Evidence.",
      ruleHolds: "Holds.",
    },
  };
  return { debt, carriedDebt, location, deviation };
};

describe("paidLine", () => {
  it("names the debt, each record answering in its place, then the command that removes it", () => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);

    const line = paidLine({
      paid: { debt: records.debt, answeredBy: [records.location, records.deviation] },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toBe(
      'claimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location note: the catalogue has no case "parses a webhook", owing "declared-not-asserted" answered by deviation world-values-through-a-port; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove the paid debt',
    );
  });
});

describe("staleLine", () => {
  it.each([
    {
      name: "debt",
      placed: "debt",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      name: "carried debt",
      placed: "carriedDebt",
      line: `claimed-type debt src/adapters/stripe-webhook.ts carried; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
  ] as const)("ends $name with the command that removes it", ({ placed, line }) => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);

    const printed = staleLine({
      stale: { placed: records[placed], reason: "credited-nothing" },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(printed).toBe(line);
  });

  it.each([
    {
      reason: "file-gone",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; its file is no longer in the repository: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      reason: "file-excluded",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; its file is excluded by the settings, so nothing there was checked: run ${PRUNE_COMMAND} to remove it`,
    },
  ] as const)("says why debt is stale when $reason", ({ reason, line }) => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);
    const printed = staleLine({
      stale: { placed: records.debt, reason },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(printed).toBe(line);
  });

  it("gives an over-counted debt its recorded and answered counts and the command that lowers it", () => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile.value,
      findings: 3,
      holding: { held: "stated" },
    };

    const line = staleLine({
      stale: { reason: "over-counted", place: records.debt.place, debt, recorded: 3, answered: 1 },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toBe(
      "claimed-type debt src/adapters/stripe-webhook.ts; it records 3 findings but answers 1: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to lower its count",
    );
  });

  it.each([
    {
      name: "an authorised location",
      placed: "location",
      line: `claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      name: "a deviation",
      placed: "deviation",
      line: `world-values-through-a-port deviation src/adapters/stripe-webhook.ts; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
  ] as const)("ends $name with the same command that removes stale debt", ({ placed, line }) => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);
    const stale: StaleRecord = { placed: records[placed], reason: "credited-nothing" };

    const printed = staleLine({ stale, pruneCommand: PRUNE_COMMAND });

    expect(printed).toBe(line);
  });

  it("says why an authorised location is stale when its file is gone", () => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);
    const stale: StaleRecord = { placed: records.location, reason: "file-gone" };

    const printed = staleLine({ stale, pruneCommand: PRUNE_COMMAND });

    expect(printed).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; its file is no longer in the repository: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it',
    );
  });
});

describe("lackingBindingLine", () => {
  it("says what an authorised location lacks when its findings report a specific it does not bind", () => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);
    const line = lackingBindingLine({
      lacking: { placed: records.location, lacking: ["target-type"] },
    });

    expect(line).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; its findings report target-type, which it does not bind: authorise each one it should answer',
    );
  });
});

describe("forfeitedLine", () => {
  it("ends forfeited debt with what to do: pay what it held in this change, then remove it", () => {
    const built = everyOk({ entries: PLACED_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const records = createPlacedRecords(built.value);

    const line = forfeitedLine({ placed: records.debt, pruneCommand: PRUNE_COMMAND });

    expect(line).toBe(
      "claimed-type debt src/adapters/stripe-webhook.ts; this change touched its file, so it no longer answers: fix what it held, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it",
    );
  });
});
