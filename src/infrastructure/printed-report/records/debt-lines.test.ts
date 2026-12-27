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
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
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
  holding: { held: "carried", lacks: [], standing: { judgement: "established" } },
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
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const deviationFile = createRepoPath(DEVIATION_FILE);
    assert(deviationFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
    };
    const deviation: PlacedRecord = {
      place: { file: deviationFile.value, index: 0 },
      record: { ...DEVIATION_RECORD, file: webhookFile.value },
    };

    const line = mapPaidToLine({
      paid: { debt, answeredBy: [location, deviation] },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts .*\bauthorised-location\b.*"parses a webhook".*"declared-not-asserted" .*\bdeviation world-values-through-a-port\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.+/u,
      ),
    );
  });
});

describe("mapStaleToLine", () => {
  it.each([
    {
      name: "debt",
      record: DEBT_RECORD,
      index: 0,
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "carried debt",
      record: CARRIED_DEBT_RECORD,
      index: 1,
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts carried; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
  ])("ends $name with the command that removes it", ({ record, index, line }) => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const placed: PlacedRecord = {
      place: { file: debtFile.value, index },
      record: { ...record, file: webhookFile.value },
    };

    const printed = mapStaleToLine({
      stale: { placed, reason: "credited-nothing" },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(printed).toEqual(line);
  });

  it.each([
    {
      reason: "file-gone",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      reason: "file-excluded",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      reason: "file-fixture",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      reason: "file-vendored",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      reason: "file-generated",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      reason: "file-in-nested-repository",
      line: expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .*\bhone\.config\.json\b.*: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
  ] as const)("says why debt is stale when $reason", ({ reason, line }) => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const placed: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };

    const printed = mapStaleToLine({
      stale: { placed, reason },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(printed).toEqual(line);
  });

  it("gives a miscounted debt its recorded and answered counts and the command that writes its count", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: StatedDebt = {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile.value,
      findings: 3,
      holding: { held: "stated" },
    };

    const line = mapStaleToLine({
      stale: {
        reason: "miscounted",
        measured: "every-check",
        place: { file: debtFile.value, index: 0 },
        debt,
        recorded: 3,
        answered: 1,
      },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .*\b3 findings\b.*\b1\b.*: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.+/u,
      ),
    );
  });

  it("gives a debt undercounted by the checks that could judge its file both counts, and says every check must judge it before the command writes its count", () => {
    const paths = { webhookFile: WEBHOOK_FILE, debtFile: DEBT_FILE };
    assert(areRepoPaths(paths));
    const { webhookFile, debtFile } = paths;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: webhookFile,
      findings: 1,
      holding: { held: "stated" },
    };

    const line = mapStaleToLine({
      stale: {
        reason: "miscounted",
        measured: "some-checks",
        place: { file: debtFile, index: 0 },
        debt,
        recorded: 1,
        answered: 3,
      },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .*\b1 finding\b.*\bat least 3\b.*: .*\bevery check\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.+/u,
      ),
    );
  });

  it.each([
    {
      name: "an authorised location",
      record: LOCATION_RECORD,
      placeFile: LOCATION_FILE,
      line: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "a deviation",
      record: DEVIATION_RECORD,
      placeFile: DEVIATION_FILE,
      line: expect.stringMatching(
        /^world-values-through-a-port deviation src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    },
  ] as const)(
    "ends $name with the same command that removes stale debt",
    ({ record, placeFile, line }) => {
      const webhookFile = createRepoPath(WEBHOOK_FILE);
      assert(webhookFile.outcome === "ok");
      const recordFile = createRepoPath(placeFile);
      assert(recordFile.outcome === "ok");
      const placed: PlacedRecord = {
        place: { file: recordFile.value, index: 0 },
        record: { ...record, file: webhookFile.value },
      };
      const stale: StaleRecord = { placed, reason: "credited-nothing" };

      const printed = mapStaleToLine({ stale, pruneCommand: PRUNE_COMMAND });

      expect(printed).toEqual(line);
    },
  );

  it("says why an authorised location is stale when its file is gone", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
    };
    const stale: StaleRecord = { placed: location, reason: "file-gone" };

    const printed = mapStaleToLine({ stale, pruneCommand: PRUNE_COMMAND });

    expect(printed).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    );
  });

  it("says something different for each reason a debt is stale", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const placed: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };

    const unfound = mapStaleToLine({
      stale: { placed, reason: "credited-nothing" },
      pruneCommand: PRUNE_COMMAND,
    });
    const gone = mapStaleToLine({
      stale: { placed, reason: "file-gone" },
      pruneCommand: PRUNE_COMMAND,
    });
    const excluded = mapStaleToLine({
      stale: { placed, reason: "file-excluded" },
      pruneCommand: PRUNE_COMMAND,
    });
    const fixture = mapStaleToLine({
      stale: { placed, reason: "file-fixture" },
      pruneCommand: PRUNE_COMMAND,
    });
    const generated = mapStaleToLine({
      stale: { placed, reason: "file-generated" },
      pruneCommand: PRUNE_COMMAND,
    });
    const nested = mapStaleToLine({
      stale: { placed, reason: "file-in-nested-repository" },
      pruneCommand: PRUNE_COMMAND,
    });

    const texts = [unfound, gone, excluded, fixture, generated, nested];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });
});

describe("mapLackingBindingToLine", () => {
  it("says what an authorised location lacks when its findings report a specific it does not bind, and how to remove it once authorised", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
    };

    const line = mapLackingBindingToLine({
      lacking: { placed: location, lacking: ["outside-party", "target-type"] },
      pruneCommand: PRUNE_COMMAND,
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; .*\boutside-party\b.*\btarget-type\b.*: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    );
  });
});

describe("mapUnreportedBindingToLine", () => {
  it("says which edition reports the target type a location binds, and to set it", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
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

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; .*\btarget-type\b.*\bclaimed-type#unlisted-cast-site\b.*\b2\b.*\b2\b.*\bcheckSettings\b/u,
      ),
    );
  });

  it("says the location's check does not report its bound target type at its edition when its binding names no edition", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
    };

    const line = mapUnreportedBindingToLine({
      unreported: {
        placed: location,
        unreported: [{ specific: "target-type", check: "acme-cast#team-casts" }],
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; (?!.*\bcheckSettings\b).*\btarget-type\b.*\bacme-cast#team-casts\b/u,
      ),
    );
  });
});

describe("mapUnreportedBindingToLine with several bindings", () => {
  it("says why each binding goes unreported, in the order given", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...LOCATION_RECORD, file: webhookFile.value },
    };

    const line = mapUnreportedBindingToLine({
      unreported: {
        placed: location,
        unreported: [
          { specific: "outside-party", check: "acme-cast#team-imports" },
          { specific: "target-type", check: "acme-cast#team-casts" },
        ],
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"; .*\boutside-party\b.*\bacme-cast#team-imports\b.*\btarget-type\b.*\bacme-cast#team-casts\b/u,
      ),
    );
  });
});

describe("mapForfeitedToLine", () => {
  it("ends forfeited debt with what to do: pay what it held in this change, then remove it", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };

    const line = mapForfeitedToLine({ placed: debt, pruneCommand: PRUNE_COMMAND });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type debt src\/adapters\/stripe-webhook\.ts; .+: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b/u,
      ),
    );
  });
});

describe("mapIncreasedToLine", () => {
  it("names the check, the changed files holding it, both totals and the amount to remove", () => {
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");
    const receiptFile = createRepoPath("src/receipt.ts");
    assert(receiptFile.outcome === "ok");
    const increased = {
      check: "loop-keyword#loop-statement",
      files: [orderFile.value, receiptFile.value],
      ceiling: 2,
      observed: 5,
    } as const;

    const line = mapIncreasedToLine({ increased });

    expect(line).toEqual(
      expect.stringMatching(
        /^loop-keyword#loop-statement .*\bsrc\/order\.ts, src\/receipt\.ts\b\D*\b2\b\D*\b5\b\D*\b3\b\D*$/u,
      ),
    );
  });
});
