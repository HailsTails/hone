import { z } from "zod";

import type { ParserText } from "../../domain/report/parser-text.ts";
import type { Result } from "../../domain/result.ts";
import { mapTextToJson } from "../content-files/parsed-json.ts";

const dependencySectionsSchema = z.object({
  peerDependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});

export type DependencySections = {
  readonly peerDependencies: Readonly<Record<string, string>>;
  readonly devDependencies: Readonly<Record<string, string>>;
};

export type DependencySectionsFault =
  | ParserText<"json">
  | { readonly kind: "pin-sections-unread"; readonly fields: readonly string[] };

export type ManifestFieldFault = ParserText<"json"> | { readonly kind: "field-unnamed" };

export const readDependencySections = (request: {
  readonly manifestText: string;
}): Result<DependencySections, DependencySectionsFault> => {
  const parsed = mapTextToJson({ text: request.manifestText });
  if (parsed.outcome === "failed") {
    return parsed;
  }
  const sections = dependencySectionsSchema.safeParse(parsed.value);
  return sections.success
    ? { outcome: "ok", value: sections.data }
    : {
        outcome: "failed",
        error: {
          kind: "pin-sections-unread",
          fields: sections.error.issues.map(({ path }) => path.join(".")),
        },
      };
};

export const readManifestField = (request: {
  readonly manifestText: string;
  readonly field: string;
}): Result<string, ManifestFieldFault> => {
  const parsed = mapTextToJson({ text: request.manifestText });
  if (parsed.outcome === "failed") {
    return parsed;
  }
  const field = z.looseObject({}).safeParse(parsed.value).data?.[request.field];
  return typeof field === "string" && field !== ""
    ? { outcome: "ok", value: field }
    : { outcome: "failed", error: { kind: "field-unnamed" } };
};
