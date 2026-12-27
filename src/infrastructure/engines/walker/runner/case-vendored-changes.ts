import {
  mapPathsToVendoredFolderChanges,
  VENDORED_CHANGES_WITHOUT_BASE,
  type VendoredChanges,
} from "../../../../domain/repository/vendored-changes.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";

export const mapCaseToVendoredChanges = (
  sourceCase: Pick<SourceCase, "fileName" | "vendored">,
): VendoredChanges => {
  const { fileName, vendored } = sourceCase;
  if (vendored === undefined) return VENDORED_CHANGES_WITHOUT_BASE;
  return {
    measured: "yes",
    folders: mapPathsToVendoredFolderChanges({
      paths: [fileName],
      vendored: vendored.map(({ versionAtBase: _versionAtBase, ...declared }) => declared),
      vendoredAtBase: vendored.map(({ versionAtBase, ...declared }) => ({
        ...declared,
        version: versionAtBase,
      })),
      excluded: [],
    }),
  };
};
