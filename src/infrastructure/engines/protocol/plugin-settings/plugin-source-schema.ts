import { z } from "zod";

import { moduleFileForm } from "../../../../application/ports/host/module-extension.ts";
import { isCatalogueName } from "../../../../domain/language-layer/catalogue-name.ts";
import type { TextForm } from "../../../../domain/report/field-refused.ts";
import { isRepoPathText } from "../../../../domain/repository/repo-path.ts";

export const pluginNamespaceSchema = z.stringFormat<TextForm>("catalogue-name", isCatalogueName);

export const pluginModulePathSchema = z.stringFormat<TextForm>(
  "piece-module",
  (text) =>
    isRepoPathText({ text }) === "repo-path" && moduleFileForm({ text }) !== "not-module-file",
);
