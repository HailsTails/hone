import { describe, expect, it } from "vitest";

import type { ContentFileFailure } from "../../../domain/content-files/content-file-failure.ts";
import { mapContentFileFailureToFields } from "./content-file-failure-fields.ts";

describe("mapContentFileFailureToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: ContentFileFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "file-unreadable",
      failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      fields: ["file-unreadable", "hone.config.json", "EACCES"],
    },
    {
      name: "file-malformed",
      failure: {
        kind: "file-malformed",
        path: "hone.config.json",
        detail: { kind: "unconverted", text: "checks: expected an array" },
      },
      fields: ["file-malformed", "hone.config.json", "checks: expected an array"],
    },
    {
      name: "a malformed file whose reader found a fault",
      failure: {
        kind: "file-malformed",
        path: "rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-named-twice", check: "loop-keyword#loops" }],
        },
      },
      fields: [
        "file-malformed",
        "rules/version-one-names.json",
        "✖ loop-keyword#loops is named by more than one clause",
      ],
    },
    {
      name: "file-unwritable",
      failure: { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EROFS" },
      fields: ["file-unwritable", "hone.eslint.mjs", "EROFS"],
    },
    {
      name: "unsupported-version",
      failure: { kind: "unsupported-version", path: "rules/CD-1/discipline.json", found: 3 },
      fields: ["unsupported-version", "rules/CD-1/discipline.json", "3"],
    },
    {
      name: "an unsupported version written as text",
      failure: { kind: "unsupported-version", path: "rules/CD-1/discipline.json", found: "3" },
      fields: ["unsupported-version", "rules/CD-1/discipline.json", '"3"'],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapContentFileFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual(fields);
  });

  it("words an install without its symptom catalogue under the file-unreadable kind, with its path", () => {
    const failure = { kind: "symptom-catalogue-absent", path: "/install/rules" } as const;

    const worded = mapContentFileFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual(["file-unreadable", "/install/rules", expect.stringMatching(/\S/u)]);
  });

  it.each([
    {
      upgradeCommand:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop",
      repair:
        "this item holds its facts in a fenced json block, the layout before 3.0; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which moves them into a .json file beside the page, and commit what it writes",
    },
    {
      upgradeCommand: undefined,
      repair:
        "this item holds its facts in a fenced json block, the layout before 3.0; run hone upgrade, which moves them into a .json file beside the page, and commit what it writes",
    },
  ])(
    "names the upgrade $upgradeCommand for an item whose facts sit in its page",
    ({ upgradeCommand, repair }) => {
      const failure: ContentFileFailure = {
        kind: "item-facts-in-page",
        path: "/work/shop/rules/typescript/symptoms/a.md",
      };

      const worded = mapContentFileFailureToFields({ failure, upgradeCommand });

      expect(worded).toEqual([
        "item-facts-in-page",
        "/work/shop/rules/typescript/symptoms/a.md:",
        repair,
      ]);
    },
  );
});
