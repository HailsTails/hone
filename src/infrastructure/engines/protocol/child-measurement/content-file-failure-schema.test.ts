import { assert, describe, expect, it } from "vitest";

import { contentFileFailureSchema, fileReadFailureSchema } from "./content-file-failure-schema.ts";

describe("contentFileFailureSchema", () => {
  it.each([
    { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    {
      kind: "file-malformed",
      path: "hone.config.json",
      detail: { kind: "unconverted", text: "checks: expected an array" },
    },
    { kind: "unsupported-version", path: "rules/symptoms/loop-keyword.json", found: 3 },
    { kind: "item-facts-in-page", path: "/install/rules/typescript/symptoms/a.md" },
    { kind: "file-unwritable", path: "hone.eslint.mjs", detail: "EROFS" },
    { kind: "symptom-catalogue-absent", path: "/install/rules" },
  ])("reads a content file failure of kind $kind back whole", (failure) => {
    const parsed = contentFileFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a kind no content file failure has", () => {
    const parsed = contentFileFailureSchema.safeParse({ kind: "git-failed", detail: "b" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});

describe("fileReadFailureSchema", () => {
  it("refuses a file failure no read meets", () => {
    const parsed = fileReadFailureSchema.safeParse({
      kind: "file-unwritable",
      path: "/install/rules/casts.json",
      detail: "EACCES",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
