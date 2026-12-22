import { describe, expect, it } from "vitest";

import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { mapSettingsRefusalToFields } from "./settings-refusal-fields.ts";

describe("mapSettingsRefusalToFields", () => {
  it.each<{ readonly failure: SettingsRefusal; readonly fields: readonly string[] }>([
    {
      failure: { kind: "landing-revision-required" },
      fields: [
        "landing-revision-required",
        expect.stringMatching(/--target\b.*--base-revision\b/u),
      ],
    },
    {
      failure: { kind: "unknown-check", address: "my check#x y" },
      fields: ["unknown-check", "my check#x y"],
    },
    {
      failure: { kind: "review-only-listed", address: "names#names" },
      fields: ["review-only-listed", "names#names:", expect.any(String)],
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
        expect.stringMatching(/\beslint\b.*\bwalker\b/u),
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
        expect.stringContaining("branch-in-a-test#conditionals"),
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
        expect.stringContaining("checkSettings"),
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
        expect.stringContaining("checkSettings"),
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
        expect.stringContaining("forfeitureOverrides"),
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
        expect.stringContaining("forfeitureOverrides"),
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
        expect.any(String),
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
        expect.stringMatching(/\blayers\b.*\bhone\.config\.json\b/u),
      ],
    },
  ])("words $failure.kind", ({ failure, fields }) => {
    const worded = mapSettingsRefusalToFields({ failure });

    expect(worded).toEqual(fields);
  });

  it.each<"check-settings-refused" | "forfeiture-override-refused">([
    "check-settings-refused",
    "forfeiture-override-refused",
  ])("gives %s a different repair when the check is unlisted than when it isn't run", (kind) => {
    const address = "claimed-type#cast-expressions";

    const [, , , unlistedRepair] = mapSettingsRefusalToFields({
      failure: { kind, address, listing: "unlisted" },
    });
    const [, , , notRunRepair] = mapSettingsRefusalToFields({
      failure: { kind, address, listing: "not-run" },
    });

    expect(unlistedRepair).not.toBe(notRunRepair);
  });
});
