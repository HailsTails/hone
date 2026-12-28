import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import { isRepositoryFolder } from "../../domain/repository/repository-folder.ts";
import { createBrandedTextSchema } from "../content-files/branded-schema.ts";

export const repositoryFolderSchema = createBrandedTextSchema({
  text: z.stringFormat<TextForm>("repo-path-without-wildcards", (text) => !text.includes("*")),
  isBranded: isRepositoryFolder,
  form: "repo-path",
});
