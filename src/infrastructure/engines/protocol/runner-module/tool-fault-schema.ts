import { z } from "zod";

import type { ToolFault } from "../../../../domain/runner/tool-fault.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import { installRootCauseSchema } from "../child-measurement/install-root-cause-schema.ts";
import {
  jsonTextSchema,
  toolTextSchema,
  unconvertedTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import { oxlintFaultSchema } from "./oxlint-fault-schema.ts";
import { pieceFaultSchema } from "./piece-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const toolFaultSchema = z.discriminatedUnion("kind", [
  unconvertedTextSchema,
  toolTextSchema,
  oxlintFaultSchema,
  z.strictObject({ kind: z.literal("working-directory-unusable"), path: z.string() }),
  z.strictObject({
    kind: z.literal("install-root-unresolvable"),
    url: z.string(),
    cause: installRootCauseSchema,
  }),
  z.strictObject({
    kind: z.literal("piece-unreadable"),
    pieceFile: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("piece-unbuilt"),
    pieceFile: z.string(),
    fault: pieceFaultSchema,
  }),
  z.strictObject({ kind: z.literal("check-rule-missing"), ruleId: z.string() }),
  z.strictObject({ kind: z.literal("file-outside-program"), file: repoPathSchema }),
  z.strictObject({
    kind: z.literal("namespace-plugin-unbuilt"),
    namespace: z.string(),
    fault: pieceFaultSchema,
  }),
  z.strictObject({ kind: z.literal("eslint-major-unsupported"), version: z.string() }),
  z.strictObject({ kind: z.literal("hone-plugin-unimportable"), importingDirectory: z.string() }),
  z.strictObject({
    kind: z.literal("namespace-plugin-unimportable"),
    importingDirectory: z.string(),
  }),
  z.strictObject({
    kind: z.literal("reused-rules-unimportable"),
    reuses: z.string(),
    importingDirectory: z.string(),
  }),
  z.strictObject({
    kind: z.literal("plugin-source-unimportable"),
    namespace: z.string(),
    source: z.string(),
    importingDirectory: z.string(),
  }),
  z.strictObject({
    kind: z.literal("install-manifest-unreadable"),
    manifest: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("install-manifest-unparseable"),
    manifest: z.string(),
    detail: jsonTextSchema,
  }),
  z.strictObject({ kind: z.literal("install-manifest-unnamed"), manifest: z.string() }),
  z.strictObject({
    kind: z.literal("suppressions-unparseable"),
    location: repoPathSchema,
    detail: jsonTextSchema,
  }),
  z.strictObject({
    kind: z.literal("suppressions-refused"),
    location: repoPathSchema,
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("suppression-outside-repository"),
    location: repoPathSchema,
    key: z.string(),
  }),
  z.strictObject({
    kind: z.literal("package-manifest-unparseable"),
    file: repoPathSchema,
    detail: jsonTextSchema,
  }),
  z.strictObject({
    kind: z.literal("package-manifest-refused"),
    file: repoPathSchema,
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("suppressions-location-outside-repository"),
    file: repoPathSchema,
    script: z.string(),
    location: z.string(),
  }),
  z.strictObject({ kind: z.literal("projection-unread"), file: repoPathSchema }),
  z.strictObject({
    kind: z.literal("projection-unwritten"),
    file: repoPathSchema,
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("projection-unremoved"),
    file: repoPathSchema,
    detail: z.string(),
  }),
  z.strictObject({ kind: z.literal("version-one-plugin-missing"), namespace: z.string() }),
  z.strictObject({
    kind: z.literal("rule-enabled-twice"),
    namespace: z.string(),
    rule: z.string(),
  }),
  z.strictObject({ kind: z.literal("rule-without-check"), ruleId: z.string() }),
  z.strictObject({ kind: z.literal("check-not-on-eslint"), address: z.string() }),
  z.strictObject({ kind: z.literal("linted-outside-repository"), path: z.string() }),
  z.strictObject({ kind: z.literal("inline-config-unreadable"), file: repoPathSchema }),
  z.strictObject({ kind: z.literal("case-inline-config-unreadable"), caseName: z.string() }),
]);

export const isToolFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof toolFaultSchema>>,
  ToolFault
> = true;
