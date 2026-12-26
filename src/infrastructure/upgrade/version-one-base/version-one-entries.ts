import { z } from "zod";

import type { BaseFileText } from "../../../application/ports/git-port.ts";
import type { StructuralExceptionEntry } from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { BaseSelection } from "../../../domain/records/upgrade/confined-at-base.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import { createSelectionFile } from "../version-one-settings/selection-file.ts";

export type VersionOneEntry = { readonly [key: string]: ReadonlyJsonValue };

export type BaseEntry = {
  readonly entry: StructuralExceptionEntry;
  readonly carried: VersionOneEntry;
};

export type VersionOneEntries = {
  readonly atBase: () => Result<readonly BaseEntry[], GitFailure>;
  readonly selectionAtBase: () => Result<BaseSelection, GitFailure>;
};

export type VersionOneReads = {
  readonly readEntries: () => Result<readonly StructuralExceptionEntry[], GitFailure>;
  readonly readText: (request: { readonly file: RepoPath }) => Result<BaseFileText, GitFailure>;
};

const versionOneEntrySchema = z.record(z.string(), z.json());

const readSelectionText = (request: {
  readonly text: string;
  readonly selectionFile: RepoPath;
}): BaseSelection => {
  const document = mapTextToJson(request);
  if (document.outcome === "failed") {
    return { presence: "unreadable-in-base" };
  }
  const selection = createSelectionFile({ document: document.value, path: request.selectionFile });
  return selection.outcome === "ok"
    ? { presence: "present-in-base", selection: selection.value }
    : { presence: "unreadable-in-base" };
};

const readSelectionAtBase = (
  request: VersionOneReads & { readonly selectionFile: RepoPath },
): Result<BaseSelection, GitFailure> => {
  const text = request.readText({ file: request.selectionFile });
  if (text.outcome === "failed") {
    return text;
  }
  return text.value.presence === "absent-from-base"
    ? { outcome: "ok", value: text.value }
    : {
        outcome: "ok",
        value: readSelectionText({ text: text.value.text, selectionFile: request.selectionFile }),
      };
};

export const createVersionOneEntries = (
  request: VersionOneReads & { readonly selectionFile: RepoPath },
): VersionOneEntries => ({
  atBase: () => {
    const read = request.readEntries();
    return read.outcome === "failed"
      ? read
      : {
          outcome: "ok",
          value: read.value.flatMap((entry) => {
            const carried = versionOneEntrySchema.safeParse(entry);
            return carried.success ? [{ entry, carried: carried.data }] : [];
          }),
        };
  },
  selectionAtBase: () => readSelectionAtBase(request),
});
