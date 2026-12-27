import { describe, expect, it } from "vitest";

import { isCommit } from "../../domain/repository/commit.ts";
import { isRepoPath } from "../../domain/repository/repo-path.ts";
import { repoPathTextSchema } from "../hone-records-folder/repo-path.ts";
import { createBrandedTextSchema } from "./branded-schema.ts";

describe("createBrandedTextSchema", () => {
  it("brands text that passes the text schema and the brand's own test", () => {
    const schema = createBrandedTextSchema({
      text: repoPathTextSchema,
      isBranded: isRepoPath,
      form: "commit",
    });

    const parsed = schema.safeParse("src/index.ts");

    expect(parsed).toEqual({ success: true, data: "src/index.ts" });
  });

  it.each<{
    readonly refusedBy: string;
    readonly text: string;
    readonly issue: object;
  }>([
    {
      refusedBy: "the brand's test",
      text: "src/index.ts",
      issue: { code: "invalid_format", format: "commit", path: [], message: "Invalid commit" },
    },
    {
      refusedBy: "the text schema, never reaching the brand",
      text: "/src/index.ts",
      issue: {
        code: "invalid_format",
        format: "repo-path",
        path: [],
        message: "not a repo-relative path",
      },
    },
  ])("refuses $text once, by $refusedBy", ({ text, issue }) => {
    const schema = createBrandedTextSchema({
      text: repoPathTextSchema,
      isBranded: isCommit,
      form: "commit",
    });

    const parsed = schema.safeParse(text);

    expect(parsed).toHaveProperty("error.issues", [issue]);
  });
});
