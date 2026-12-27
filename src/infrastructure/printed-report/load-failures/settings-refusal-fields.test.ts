import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { mapSettingsRefusalToFields } from "./settings-refusal-fields.ts";

describe("mapSettingsRefusalToFields", () => {
  it.each([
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
  ] as const)("words $failure.kind", ({ failure, fields }) => {
    const worded = mapSettingsRefusalToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual(fields);
  });

  it("words an excluded vendored folder with the folder, the exclude entry and where to move it", () => {
    const paths = { folder: "vendor/sdk", exclude: "third-party" };
    assert(areRepoPaths(paths));
    const failure = {
      kind: "vendored-folder-excluded",
      address: "edit-inside-vendored-code#vendored-changes",
      ...paths,
    } as const;

    const worded = mapSettingsRefusalToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "vendored-folder-excluded",
      "edit-inside-vendored-code#vendored-changes",
      "vendor/sdk:",
      expect.stringContaining("third-party"),
    ]);
  });

  it.each<"check-settings-refused" | "forfeiture-override-refused">([
    "check-settings-refused",
    "forfeiture-override-refused",
  ])("gives %s a different repair when the check is unlisted than when it isn't run", (kind) => {
    const address = "claimed-type#cast-expressions";

    const [, , , unlistedRepair] = mapSettingsRefusalToFields({
      failure: { kind, address, listing: "unlisted" },
      upgradeCommand: undefined,
    });
    const [, , , notRunRepair] = mapSettingsRefusalToFields({
      failure: { kind, address, listing: "not-run" },
      upgradeCommand: undefined,
    });

    expect(unlistedRepair).not.toBe(notRunRepair);
  });
});

describe("mapSettingsRefusalToFields, the settings file's own failures", () => {
  it.each([
    {
      failure: { kind: "reserved-rule-set-name", name: "hone" },
      fields: ["reserved-rule-set-name", "hone"],
    },
    {
      failure: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      fields: ["rule-set-name-collision", "acme", "Acme"],
    },
    {
      failure: { kind: "config-absent", repo: "/work/shop" },
      fields: [
        "config-absent",
        "/work/shop",
        "holds no hone.config.json; give the folder that holds it, usually the repository root",
      ],
    },
    {
      failure: { kind: "settings-in-both-versions", repo: "/work/shop" },
      fields: [
        "settings-in-both-versions",
        "/work/shop:",
        "it holds both disciplines.json and hone.config.json; keep the one this repository runs on and remove the other",
      ],
    },
    {
      failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      fields: [
        "upgrade-needed",
        "disciplines.json:",
        "this is a version 1 file; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites every version 1 file for this version, and commit what it writes",
      ],
    },
    {
      failure: { kind: "upgrade-needed", path: "hone.config.json", outdated: "layers-object-form" },
      fields: [
        "upgrade-needed",
        "hone.config.json:",
        "layers is in its earlier form, an object of three folder lists; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites it as an ordered list of named layers, and commit what it writes",
      ],
    },
  ] as const)("words $failure.kind", ({ failure, fields }) => {
    const worded = mapSettingsRefusalToFields({
      failure,
      upgradeCommand:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop",
    });

    expect(worded).toEqual(fields);
  });

  it("names plain hone upgrade when no command could be built", () => {
    const failure: SettingsRefusal = {
      kind: "upgrade-needed",
      path: "disciplines.json",
      outdated: "version-one-file",
    };

    const worded = mapSettingsRefusalToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "upgrade-needed",
      "disciplines.json:",
      "this is a version 1 file; run hone upgrade, which rewrites every version 1 file for this version, and commit what it writes",
    ]);
  });
});
