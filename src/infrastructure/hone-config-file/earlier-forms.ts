import { z } from "zod";

import type { EarlierFormsRewrite } from "../../application/ports/settings/settings-file-format.ts";
import type { EarlierFormKey } from "../../domain/settings/conventions.ts";

const objectSchema = z.record(z.string(), z.unknown());

const testFilesObjectFormSchema = z.object({ testFiles: objectSchema });

export const findEarlierForms = (request: {
  readonly document: unknown;
}): readonly EarlierFormKey[] =>
  testFilesObjectFormSchema.safeParse(request.document).success ? ["testFiles"] : [];

const mapTestFilesToEntry = (
  testFiles: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> => ({
  folders: ["."],
  ...Object.fromEntries(
    Object.entries(testFiles).map(([key, given]) => [
      key === "folders" ? "testFolders" : key,
      given,
    ]),
  ),
});

export const mapEarlierFormsToDocument = (request: {
  readonly document: unknown;
}): EarlierFormsRewrite => {
  const held = objectSchema.safeParse(request.document);
  const form = testFilesObjectFormSchema.safeParse(request.document);
  return held.success && form.success
    ? {
        document: { ...held.data, testFiles: [mapTestFilesToEntry(form.data.testFiles)] },
        rewritten: findEarlierForms(request),
      }
    : { document: request.document, rewritten: [] };
};
