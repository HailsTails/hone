import { assert, expect, it } from "vitest";

import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { Debt, Deviation } from "../hone-records/hone-record.ts";
import { createBaselinedPairs, createLandingPairs } from "./landing-escapes.ts";

const CAST: CheckAddressText = "claimed-type#unlisted-cast-site";

const CAST_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  reach: {
    reaches: "one-check",
    check: { name: "unlisted-cast-site", symptom: { ruleSet: "hone", name: "claimed-type" } },
  },
  holding: { held: "stated" },
  findings: 1,
} satisfies Omit<Debt, "file">;

it("asks for the landing of each one-check debt pair on a changed file, at its path before a rename", () => {
  const paths = everyOk({
    entries: [
      "hone-records/debt/claimed-type.json",
      "src/order.ts",
      "src/kept.ts",
      "src/old-order.ts",
    ] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [ledger, order, kept, oldOrder] = paths.value;
  const records = [
    { place: { file: ledger, index: 0 }, record: { ...CAST_DEBT, file: order } },
    { place: { file: ledger, index: 1 }, record: { ...CAST_DEBT, file: kept } },
  ];
  const renamed = new Map([[order, { basePath: oldOrder, content: "edited" }]] as const);

  const pairs = createLandingPairs({ records, changed: new Set([order]), renamed });

  expect(pairs).toEqual([
    { check: CAST, file: "src/order.ts", landingFile: "src/old-order.ts", ruleSet: "hone" },
  ]);
});

it("asks for no landing of a record that is not debt, beside a debt on the same changed file", () => {
  const paths = everyOk({
    entries: ["hone-records/debt/claimed-type.json", "src/order.ts"] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [ledger, order] = paths.value;
  const deviation: Deviation = {
    kind: "deviation",
    recipe: { ruleSet: "hone", name: "claimed-type" },
    file: order,
    reasonFails: "a",
    evidence: "b",
    ruleHolds: "c",
  };
  const records = [
    { place: { file: ledger, index: 0 }, record: deviation },
    { place: { file: ledger, index: 1 }, record: { ...CAST_DEBT, file: order } },
  ];

  const pairs = createLandingPairs({ records, changed: new Set([order]), renamed: new Map() });

  expect(pairs).toEqual([
    { check: CAST, file: "src/order.ts", landingFile: "src/order.ts", ruleSet: "hone" },
  ]);
});

it.each([
  {
    atHead: "lines",
    baselined: [{ check: CAST, file: "src/order.ts", ruleSet: { name: "acme" } }],
  },
  { atHead: "to-end-of-file", baselined: [] },
] as const)(
  "baselines a pair file-wide at landing only where its head directive reaches $atHead",
  ({ atHead, baselined }) => {
    const paths = everyOk({
      entries: ["src/order.ts", "src/unread.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [order, unread] = paths.value;
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const ruleSet = { name: name.value };
    const landing = [
      { check: CAST, file: order, ruleSet, landing: "file-wide" },
      { check: CAST, file: unread, ruleSet, landing: "unread" },
    ] as const;
    const exceptions = [
      {
        kind: "inline-disable",
        check: CAST,
        ruleSet,
        file: order,
        line: 3,
        text: "// directive",
        reach: "one-check",
        extent: atHead,
      },
    ] as const;

    const pairs = createBaselinedPairs({ landing, exceptions });

    expect(pairs).toEqual(baselined);
  },
);
