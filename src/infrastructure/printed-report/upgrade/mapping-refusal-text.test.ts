import { describe, expect, it } from "vitest";

import type { UpgradeRefusal } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import { mapMappingRefusalToLine } from "./mapping-refusal-text.ts";

type LineRow = { readonly name: string; readonly refusal: UpgradeRefusal; readonly line: string };

describe("mapMappingRefusalToLine", () => {
  it.each<LineRow>([
    {
      name: "a project clause with no version 2 check",
      refusal: { kind: "clause-without-check", clause: "acme/CD-1#thing" },
      line: expect.stringMatching(/^acme\/CD-1#thing\b.*\bdisciplines\.json\b/u),
    },
    {
      name: "confined packages that cannot be read",
      refusal: { kind: "confined-packages-unreadable", clause: "CD-19#import-boundaries" },
      line: expect.stringMatching(/\bCD-19#import-boundaries\b.*\bdisciplines\.json\b/u),
    },
    {
      name: "a check whose symptom no catalogue holds",
      refusal: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "claimed-type" } },
      line: expect.stringMatching(
        /^claimed-type\b.*https:\/\/github\.com\/HailsTails\/hone\/issues\b/u,
      ),
    },
    {
      name: "a check with no engine on its mechanism",
      refusal: { kind: "no-engine-on-mechanism", check: "first#one", mechanism: "eslint" },
      line: expect.stringMatching(
        /^first#one\b.*\beslint\b.*https:\/\/github\.com\/HailsTails\/hone\/issues\b/u,
      ),
    },
    {
      name: "a check two engines could run",
      refusal: {
        kind: "two-engines-on-mechanism",
        check: "first#one",
        mechanism: "walker",
        engines: ["eslint", "tsc"],
      },
      line: expect.stringMatching(
        /^first#one\b.*\beslint\b.*\btsc\b.*\bwalker\b.*https:\/\/github\.com\/HailsTails\/hone\/issues\b/u,
      ),
    },
    {
      name: "a name records cannot be filed under",
      refusal: { kind: "records-name-refused", name: "first-name" },
      line: expect.stringMatching(
        /^first-name\b.*https:\/\/github\.com\/HailsTails\/hone\/issues\b/u,
      ),
    },
  ])("writes $name as the line that says what to do", ({ refusal, line }) => {
    const written = mapMappingRefusalToLine({ refusal });

    expect(written).toEqual(line);
  });

  it("words a clause with no check apart from a clause whose confined packages cannot be read", () => {
    const clause = "CD-19#import-boundaries";

    const unchecked = mapMappingRefusalToLine({
      refusal: { kind: "clause-without-check", clause },
    });
    const unreadable = mapMappingRefusalToLine({
      refusal: { kind: "confined-packages-unreadable", clause },
    });

    expect(unchecked).not.toBe(unreadable);
  });
});
