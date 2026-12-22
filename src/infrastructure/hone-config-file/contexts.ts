import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import type { Context } from "../../domain/settings/conventions.ts";
import {
  type HolderFaultKinds,
  mapListedHoldersToFaults,
} from "../../domain/settings/listed-holders.ts";
import type { ContextsFault } from "../../domain/settings/settings-fault.ts";
import { literalRepoPathSchema } from "../hone-records-folder/repo-path.ts";

const CONTEXT_NAME = /^[\w-]+$/;

const contextWireSchema = z.strictObject({
  name: z.stringFormat<TextForm>("context-name", CONTEXT_NAME),
  folders: z.array(literalRepoPathSchema).min(1),
  reaches: z.array(z.string()),
});

export const contextsWireSchema = z
  .array(contextWireSchema)
  .min(1)
  .transform((contexts): readonly Context[] => contexts);

const CONTEXT_FAULT_KINDS: HolderFaultKinds<ContextsFault> = {
  namedTwice: (context) => ({ kind: "context-named-twice", context }),
  folderListedTwice: (folder) => ({ kind: "context-folder-listed-twice", folder }),
  laterReached: ({ holder, reached }) => ({
    kind: "later-context-reached",
    context: holder,
    reached,
  }),
  reachedTwice: ({ holder, reached }) => ({
    kind: "context-reached-twice",
    context: holder,
    reached,
  }),
};

export const mapContextsToFaults = (contexts: readonly Context[]): readonly ContextsFault[] =>
  mapListedHoldersToFaults({ holders: contexts, kinds: CONTEXT_FAULT_KINDS });
