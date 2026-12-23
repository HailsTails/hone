import { assert, describe, expect, it } from "vitest";

import { settingsRefusalSchema } from "./settings-refusal-schema.ts";

describe("settingsRefusalSchema", () => {
  it.each([
    { kind: "unknown-check", address: "claimed-type#casts" },
    { kind: "landing-revision-required" },
    { kind: "reserved-rule-set-name", name: "hone" },
    { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
    { kind: "upgrade-needed", path: "hone.config.json", outdated: "layers-object-form" },
    { kind: "config-absent", repo: "/repo" },
    { kind: "settings-in-both-versions", repo: "/repo" },
  ])("reads back a settings refusal of kind $kind", (refusal) => {
    const parsed = settingsRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses an upgrade needed for a form the settings never had", () => {
    const parsed = settingsRefusalSchema.safeParse({
      kind: "upgrade-needed",
      path: "hone.config.json",
      outdated: "yaml",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["outdated"]);
  });

  it("refuses a kind no settings refusal has", () => {
    const parsed = settingsRefusalSchema.safeParse({
      kind: "file-unreadable",
      path: "a",
      detail: "b",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
