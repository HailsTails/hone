import { z } from "zod";

import type { EarlierFormsRewrite } from "../../application/ports/settings/settings-file-format.ts";
import { EARLIER_FORM_KEYS, type EarlierFormKey } from "../../domain/settings/conventions.ts";
import { findLegacyIntegrationSuffixesOverride } from "./test-files.ts";

const objectSchema = z.record(z.string(), z.unknown());

const namesSchema = z.array(z.string()).min(1);

type RootEntry = Readonly<Record<string, unknown>>;

const findTestFilesEntry = (given: unknown): RootEntry | undefined => {
  const form = objectSchema.safeParse(given);
  if (!form.success) return undefined;
  const integrationSuffixes = Object.hasOwn(form.data, "integrationSuffixes")
    ? undefined
    : findLegacyIntegrationSuffixesOverride({ suffixes: form.data["suffixes"] });
  return {
    folders: ["."],
    ...Object.fromEntries(
      Object.entries(form.data).map(([key, written]) => [
        key === "folders" ? "testFolders" : key,
        written,
      ]),
    ),
    ...(integrationSuffixes === undefined ? {} : { integrationSuffixes }),
  };
};

const findFixturesEntry = (given: unknown): RootEntry | undefined => {
  const form = namesSchema.safeParse(given);
  return form.success ? { folders: ["."], names: form.data } : undefined;
};

const ENTRY_FINDERS: Readonly<Record<EarlierFormKey, (given: unknown) => RootEntry | undefined>> = {
  testFiles: findTestFilesEntry,
  fixtures: findFixturesEntry,
};

const mapDocumentToRootEntries = (
  document: Readonly<Record<string, unknown>>,
): readonly { readonly key: EarlierFormKey; readonly entry: RootEntry }[] =>
  EARLIER_FORM_KEYS.flatMap((key) => {
    const entry = ENTRY_FINDERS[key](document[key]);
    return entry === undefined ? [] : [{ key, entry }];
  });

export const mapEarlierFormsToDocument = (request: {
  readonly document: unknown;
}): EarlierFormsRewrite => {
  const held = objectSchema.safeParse(request.document);
  if (!held.success) return { document: request.document, rewritten: [] };
  const found = mapDocumentToRootEntries(held.data);
  return {
    document: {
      ...held.data,
      ...Object.fromEntries(found.map(({ key, entry }) => [key, [entry]])),
    },
    rewritten: found.map(({ key }) => key),
  };
};

export const findEarlierForms = (request: {
  readonly document: unknown;
}): readonly EarlierFormKey[] => mapEarlierFormsToDocument(request).rewritten;
