import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { NOT_A_REPO_PATH, isRepoPath, isRepoPathText } from "../../domain/repository/repo-path.ts";
import { createBrandedTextSchema } from "../content-files/branded-schema.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";

export const repoPathTextSchema = z.stringFormat<TextForm>(
  "repo-path",
  (text) => isRepoPathText({ text }) === "repo-path",
  { error: NOT_A_REPO_PATH },
);

export const createBrandedRepoPathSchema = (request: {
  readonly text: z.ZodType<string, string>;
}) => createBrandedTextSchema({ text: request.text, isBranded: isRepoPath, form: "repo-path" });

export const literalRepoPathSchema = createBrandedRepoPathSchema({
  text: repoPathTextSchema.check(
    z.stringFormat<TextForm>("repo-path-without-wildcards", (text) => !text.includes("*")),
  ),
});

export const repoPathSchema = createBrandedRepoPathSchema({ text: repoPathTextSchema });

export const isRepoPathSchemaEqual: Equal<z.output<typeof repoPathSchema>, RepoPath> = true;
