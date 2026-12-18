import { assert, describe, expect, it } from "vitest";

import type { Recipe, Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../../domain/records/answering/answering.ts";
import type {
  AuthorisedLocation,
  Debt,
  Deviation,
  PlacedRecord,
  StatedDebt,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  mapIncreasedToLine,
  mapForfeitedToLine,
  mapLackingBindingToLine,
  mapUnreportedBindingToLine,
  mapPaidToLine,
  mapStaleToLine,
} from "./debt-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "gives-a-value-its-type",
        title: "Gives a value its type",
        standing: "accepted",
        owes: [
          {
            kind: "rule",
            rule: {
              ruleSet: TOOL_RULE_SET,
              name: "declared-not-asserted",
              title: "Declared, not asserted",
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
      situation: "or needs it narrower",
      points: [
        {
          kind: "rule",
          rule: {
            ruleSet: TOOL_RULE_SET,
            name: "declared-not-asserted",
            title: "Declared, not asserted",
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

const DEBT_RECORD = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const CARRIED_DEBT_RECORD = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: WHOLE_SYMPTOM,
  holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
} satisfies Omit<Debt, "file">;

const LOCATION_RECORD = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const DEVIATION_RECORD = {
  kind: "deviation",
  recipe: WORLD_VALUES_THROUGH_A_PORT,
  reasonFails: "Fails.",
  evidence: "Evidence.",
  ruleHolds: "Holds.",
} satisfies Omit<Deviation, "file">;

describe("mapPaidToLine", () => {
  it("names the debt, each record answering in its place, then the command that removes it", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, DEBT_FILE, LOCATION_FILE, DEVIATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, debtFile, locationFile, deviationFile] = paths.value;
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };
    const location: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile },
    };
    const deviation: PlacedRecord = {
      place: { file: deviationFile, index: 0 },
      record: { ...DEVIATION_RECORD, file: webhookFile },
    };

    const line = mapPaidToLine({
      paid: { debt, answeredBy: [location, deviation] },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toBe(
      'claimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location note: the catalogue has no case "parses a webhook", owing "declared-not-asserted" answered by deviation world-values-through-a-port; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove the paid debt',
    );
  });
});

describe("mapStaleToLine", () => {
  it.each([
    {
      name: "debt",
      record: DEBT_RECORD,
      index: 0,
      line: `claimed-type debt src/adapters/stripe-webhook.ts; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      name: "carried debt",
      record: CARRIED_DEBT_RECORD,
      index: 1,
      line: `claimed-type debt src/adapters/stripe-webhook.ts carried; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
  ])("ends $name with the command that removes it", ({ record, index, line }) => {
    const paths = everyOk({ entries: [WEBHOOK_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [webhookFile, debtFile] = paths.value;
    const placed: PlacedRecord = {
      place: { file: debtFile, index },
      record: { ...record, file: webhookFile },
    };

    const printed = mapStaleToLine({
      stale: { placed, reason: "credited-nothing" },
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
    {
      reason: "file-fixture",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; its file is in a fixture folder, which holds test data no check judges: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      reason: "file-generated",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; its file is declared generated, so the checks it reaches leave it to its outside party: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      reason: "file-in-nested-repository",
      line: `claimed-type debt src/adapters/stripe-webhook.ts; its file is in a folder with its own hone.config.json, whose own check judges it: run ${PRUNE_COMMAND} to remove it`,
    },
  ] as const)("says why debt is stale when $reason", ({ reason, line }) => {
    const paths = everyOk({ entries: [WEBHOOK_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [webhookFile, debtFile] = paths.value;
    const placed: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };

    const printed = mapStaleToLine({
      stale: { placed, reason },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(printed).toBe(line);
  });

  it("gives an over-counted debt its recorded and answered counts and the command that lowers it", () => {
    const paths = everyOk({ entries: [WEBHOOK_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [webhookFile, debtFile] = paths.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile,
      findings: 3,
      holding: { held: "stated" },
    };

    const line = mapStaleToLine({
      stale: {
        reason: "over-counted",
        place: { file: debtFile, index: 0 },
        debt,
        recorded: 3,
        answered: 1,
      },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toBe(
      "claimed-type debt src/adapters/stripe-webhook.ts; it records 3 findings but answers 1: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to lower its count",
    );
  });

  it.each([
    {
      name: "an authorised location",
      record: LOCATION_RECORD,
      placeFile: LOCATION_FILE,
      line: `claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
    {
      name: "a deviation",
      record: DEVIATION_RECORD,
      placeFile: DEVIATION_FILE,
      line: `world-values-through-a-port deviation src/adapters/stripe-webhook.ts; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
    },
  ] as const)(
    "ends $name with the same command that removes stale debt",
    ({ record, placeFile, line }) => {
      const paths = everyOk({
        entries: [WEBHOOK_FILE, placeFile] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [webhookFile, recordFile] = paths.value;
      const placed: PlacedRecord = {
        place: { file: recordFile, index: 0 },
        record: { ...record, file: webhookFile },
      };
      const stale: StaleRecord = { placed, reason: "credited-nothing" };

      const printed = mapStaleToLine({ stale, pruneCommand: PRUNE_COMMAND });

      expect(printed).toBe(line);
    },
  );

  it("says why an authorised location is stale when its file is gone", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, locationFile] = paths.value;
    const location: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile },
    };
    const stale: StaleRecord = { placed: location, reason: "file-gone" };

    const printed = mapStaleToLine({ stale, pruneCommand: PRUNE_COMMAND });

    expect(printed).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; its file is no longer in the repository: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it',
    );
  });
});

describe("mapLackingBindingToLine", () => {
  it("says what an authorised location lacks when its findings report a specific it does not bind, and how to remove it once authorised", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, locationFile] = paths.value;
    const location: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile },
    };

    const line = mapLackingBindingToLine({
      lacking: { placed: location, lacking: ["target-type"] },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; its findings report target-type, which it does not bind: authorise each one it should answer, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it',
    );
  });
});

describe("mapUnreportedBindingToLine", () => {
  it("says which edition reports the target type a location binds, and to set it", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, locationFile] = paths.value;
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile },
    };

    const line = mapUnreportedBindingToLine({
      unreported: {
        placed: location,
        unreported: [
          {
            specific: "target-type",
            check: "claimed-type#unlisted-cast-site",
            from: secondEdition.value,
          },
        ],
      },
    });

    expect(line).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; it binds target-type, which claimed-type#unlisted-cast-site reports from edition 2: set its edition to 2 or later in checkSettings',
    );
  });

  it("says the location's check does not report its bound target type at its edition when its binding names no edition", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, locationFile] = paths.value;
    const location: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile },
    };

    const line = mapUnreportedBindingToLine({
      unreported: {
        placed: location,
        unreported: [{ specific: "target-type", check: "acme-cast#team-casts" }],
      },
    });

    expect(line).toBe(
      'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"; it binds target-type, which acme-cast#team-casts does not report at the edition it runs',
    );
  });
});

describe("mapForfeitedToLine", () => {
  it("ends forfeited debt with what to do: pay what it held in this change, then remove it", () => {
    const paths = everyOk({ entries: [WEBHOOK_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [webhookFile, debtFile] = paths.value;
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };

    const line = mapForfeitedToLine({ placed: debt, pruneCommand: PRUNE_COMMAND });

    expect(line).toBe(
      "claimed-type debt src/adapters/stripe-webhook.ts; this change touched its file, so it no longer answers: fix what it held, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it",
    );
  });
});

describe("mapIncreasedToLine", () => {
  it("names the check, the changed files holding it, both totals and the amount to remove", () => {
    const paths = everyOk({
      entries: ["src/order.ts", "src/receipt.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, receiptFile] = paths.value;
    const increased = {
      check: "loop-keyword#loop-statement",
      files: [orderFile, receiptFile],
      ceiling: 2,
      observed: 5,
    } as const;

    const line = mapIncreasedToLine({ increased });

    expect(line).toBe(
      "loop-keyword#loop-statement in src/order.ts, src/receipt.ts: landing 2, observed 5; remove 3",
    );
  });
});
