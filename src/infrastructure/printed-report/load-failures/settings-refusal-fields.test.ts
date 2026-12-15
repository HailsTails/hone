import { describe, expect, it } from "vitest";

import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { mapSettingsRefusalToFields } from "./settings-refusal-fields.ts";

describe("mapSettingsRefusalToFields", () => {
  it.each<{ readonly failure: SettingsRefusal; readonly fields: readonly string[] }>([
    {
      failure: { kind: "landing-revision-required" },
      fields: [
        "landing-revision-required",
        "no-new-findings holds debt to its count at the landing commit; give --target the branch this change lands on, such as origin/main, in place of any --base-revision",
      ],
    },
    {
      failure: { kind: "unknown-check", address: "my check#x y" },
      fields: ["unknown-check", "my check#x y"],
    },
    {
      failure: { kind: "review-only-listed", address: "names#names" },
      fields: [
        "review-only-listed",
        "names#names:",
        "a check enforced by review has no engine and is left out of checks; remove it",
      ],
    },
    {
      failure: {
        kind: "duplicate-check",
        key: "checks",
        address: "claimed-type#cast-expressions",
        prefixedAddress: "hone/claimed-type#cast-expressions",
      },
      fields: [
        "duplicate-check",
        "checks",
        "claimed-type#cast-expressions",
        "hone/claimed-type#cast-expressions",
      ],
    },
    {
      failure: {
        kind: "engine-not-allowed",
        address: "claimed-type#cast-expressions",
        engine: "eslint",
        engines: ["eslint", "walker"],
      },
      fields: [
        "engine-not-allowed",
        "claimed-type#cast-expressions",
        "eslint:",
        "it runs on eslint or walker; list it with one of those",
      ],
    },
    {
      failure: {
        kind: "checks-run-together",
        address: "branch-in-a-test#conditionals",
        others: ["branch-in-a-test#loops", "branch-in-a-test#ternaries"],
      },
      fields: [
        "checks-run-together",
        "branch-in-a-test#conditionals",
        "branch-in-a-test#loops branch-in-a-test#ternaries:",
        "these checks are one rule today, so they run together; list each of them as branch-in-a-test#conditionals is listed",
      ],
    },
    {
      failure: {
        kind: "check-settings-refused",
        address: "claimed-type#cast-expressions",
        listing: "unlisted",
      },
      fields: [
        "check-settings-refused",
        "claimed-type#cast-expressions",
        "unlisted:",
        "checkSettings gives settings only to a check listed to run; list it under checks or remove its settings",
      ],
    },
    {
      failure: {
        kind: "check-settings-refused",
        address: "claimed-type#cast-expressions",
        listing: "not-run",
      },
      fields: [
        "check-settings-refused",
        "claimed-type#cast-expressions",
        "not-run:",
        "checkSettings gives settings only to a check listed to run; run it or remove its settings",
      ],
    },
    {
      failure: {
        kind: "forfeiture-override-refused",
        address: "long-function#function-length",
        listing: "unlisted",
      },
      fields: [
        "forfeiture-override-refused",
        "long-function#function-length",
        "unlisted:",
        "forfeitureOverrides sets the forfeiture only of a check listed to run; list it under checks or remove it from forfeitureOverrides",
      ],
    },
    {
      failure: {
        kind: "forfeiture-override-refused",
        address: "long-function#function-length",
        listing: "not-adopted",
      },
      fields: [
        "forfeiture-override-refused",
        "long-function#function-length",
        "not-adopted:",
        "forfeitureOverrides sets the forfeiture only of a check listed to run; run it or remove it from forfeitureOverrides",
      ],
    },
    {
      failure: {
        kind: "check-settings-differ",
        address: "branch-in-a-test#loops",
        other: "branch-in-a-test#conditionals",
      },
      fields: [
        "check-settings-differ",
        "branch-in-a-test#loops",
        "branch-in-a-test#conditionals:",
        "these checks are one rule today, so they take one set of settings; give them the same settings",
      ],
    },
    {
      failure: {
        kind: "convention-undeclared",
        address: "inner-layer-imports-outer#layer-order",
        key: "layers",
      },
      fields: [
        "convention-undeclared",
        "inner-layer-imports-outer#layer-order",
        "layers:",
        "the check reads layers, which hone.config.json does not declare; declare layers, or list the check as not-adopted",
      ],
    },
  ])("words $failure.kind", ({ failure, fields }) => {
    const worded = mapSettingsRefusalToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
