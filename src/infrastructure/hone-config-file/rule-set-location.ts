import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { RuleSetLocation } from "../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";

const LEADING_CURRENT_DIRECTORY = "./";

export const ruleSetLocationSchema = z.union([
  z
    .enum([".", LEADING_CURRENT_DIRECTORY])
    .transform((): RuleSetLocation => ({ location: "repo-root" })),
  z
    .string()
    .transform((text) =>
      text.startsWith(LEADING_CURRENT_DIRECTORY)
        ? text.slice(LEADING_CURRENT_DIRECTORY.length)
        : text,
    )
    .pipe(repoPathSchema)
    .transform((path): RuleSetLocation => ({ location: "folder", path })),
]);

export const ruleSetLocationTextSchema = z.stringFormat<TextForm>(
  "rule-set-location",
  (text) => ruleSetLocationSchema.safeParse(text).success,
);
