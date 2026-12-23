import type { Context } from "../../../../../domain/settings/conventions.ts";
import { mapHoldersToReach } from "../../../../../domain/settings/folder-holders.ts";
import {
  type DeclaredHolders,
  createListedHolderImportCheck,
  type ListedHolderImport,
} from "../../runner/pieces/listed-holder-import-check.ts";

const readDeclaredContexts = (declared: DeclaredHolders): readonly Context[] => declared.contexts;

const mapImportToUnreachedContext = (sight: ListedHolderImport<Context>): string | undefined => {
  if (sight.targetHolder === undefined) return undefined;
  return mapHoldersToReach({ importer: sight.holder, target: sight.targetHolder }) === "reached"
    ? undefined
    : `${sight.targetHolder.name}, which it does not reach`;
};

export const check = createListedHolderImportCheck({
  readHolders: readDeclaredContexts,
  judgeHolder: () => "judged",
  judgedFiles: "every file",
  found: mapImportToUnreachedContext,
});
