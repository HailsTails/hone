import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import { literalRepoPathSchema, repoPathSchema } from "./repo-path.ts";

const ACCEPTED = [
  "a.ts",
  "src/a.ts",
  "é.ts",
  "src/.hidden/a.ts",
  "a..b.ts",
  "packages/hone/core/values/repo-path.ts",
];

const REFUSED = [
  "",
  "/a.ts",
  "/home/user/repo/a.ts",
  ".",
  "..",
  "./a.ts",
  "a/./b.ts",
  "a/.",
  "../a.ts",
  "a/../b.ts",
  "a/..",
  "a//b.ts",
  "a/",
  "a\\b.ts",
  "C:\\repo\\a.ts",
  "C:/x",
  "c:/x",
  "C:x",
  "C:",
  "a\nb.ts",
  "a\rb.ts",
  "a\u0000b.ts",
  "src/a.ts\n",
];

describe("repoPathSchema", () => {
  it.each(ACCEPTED)("accepts %j", (text) => {
    const parsed = repoPathSchema.safeParse(text);

    expect(parsed.success).toBe(true);
  });

  it.each(REFUSED)("refuses %j", (text) => {
    const parsed = repoPathSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });

  it("parses a path to the same text", () => {
    const parsed = repoPathSchema.safeParse("src/é.ts");

    expect(parsed).toEqual({ success: true, data: "src/é.ts" });
  });

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: repoPathSchema, document: "/src" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: [], refusal: { kind: "text-misformed", form: "repo-path" } },
      ],
    });
  });
});

describe("literalRepoPathSchema", () => {
  it("keeps a path that names one place", () => {
    const parsed = literalRepoPathSchema.safeParse("src/é.ts");

    expect(parsed).toEqual({ success: true, data: "src/é.ts" });
  });

  it.each(["src/*.ts", "src/**", "/src"])("refuses %j", (text) => {
    const parsed = literalRepoPathSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: literalRepoPathSchema, document: "src/*.ts" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    });
  });
});
