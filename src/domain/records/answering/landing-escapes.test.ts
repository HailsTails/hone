import { expect, it } from "vitest";

import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { Debt } from "../hone-records/hone-record.ts";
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
  const ledger = repoPathOf("hone-records/debt/claimed-type.json");
  const records = [
    {
      place: { file: ledger, index: 0 },
      record: { ...CAST_DEBT, file: repoPathOf("src/order.ts") },
    },
    {
      place: { file: ledger, index: 1 },
      record: { ...CAST_DEBT, file: repoPathOf("src/kept.ts") },
    },
  ];
  const renamed = new Map([
    [repoPathOf("src/order.ts"), { basePath: repoPathOf("src/old-order.ts"), content: "edited" }],
  ] as const);

  const pairs = createLandingPairs({
    records,
    changed: new Set([repoPathOf("src/order.ts")]),
    renamed,
  });

  expect(pairs).toEqual([
    { check: CAST, file: "src/order.ts", landingFile: "src/old-order.ts", ruleSet: "hone" },
  ]);
});

const ACME = { name: ruleSetNameOf("acme") };

it.each([
  { atHead: "lines", baselined: [{ check: CAST, file: "src/order.ts", ruleSet: ACME }] },
  { atHead: "to-end-of-file", baselined: [] },
] as const)(
  "baselines a pair file-wide at landing only where its head directive reaches $atHead",
  ({ atHead, baselined }) => {
    const order = repoPathOf("src/order.ts");
    const landing = [
      { check: CAST, file: order, ruleSet: ACME, landing: "file-wide" },
      { check: CAST, file: repoPathOf("src/unread.ts"), ruleSet: ACME, landing: "unread" },
    ] as const;
    const exceptions = [
      {
        kind: "inline-disable",
        check: CAST,
        ruleSet: ACME,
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
