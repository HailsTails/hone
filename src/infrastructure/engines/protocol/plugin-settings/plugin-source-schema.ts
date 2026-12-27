import { z } from "zod";

import { moduleFileForm } from "../../../../application/ports/host/module-extension.ts";
import type { TextForm } from "../../../../domain/json-values/field-refused.ts";
import { isRepoPathText } from "../../../../domain/repository/repo-path.ts";
import { PLUGIN_NAMESPACE_SHAPE } from "./plugin-namespace.ts";

export const pluginNamespaceSchema = z.stringFormat<TextForm>(
  "catalogue-name",
  PLUGIN_NAMESPACE_SHAPE,
);

export const pluginModulePathSchema = z.stringFormat<TextForm>(
  "piece-module",
  (text) =>
    isRepoPathText({ text }) === "repo-path" && moduleFileForm({ text }) !== "not-module-file",
);
