import { z } from "zod";

import type { VendoredFault } from "../../domain/settings/settings-fault.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import { mapTextToJson } from "../content-files/parsed-json.ts";
import { literalRepoPathSchema } from "../hone-records-folder/repo-path.ts";
import { mapValuesToRepeated } from "./repeated-values.ts";

const vendoredFolderSchema = z.strictObject({
  folder: literalRepoPathSchema,
  outsideParty: z.string().min(1),
  version: z.string().min(1),
});

export const vendoredWireSchema = z.array(vendoredFolderSchema).min(1);

export const vendoredSinceBaseWireSchema = z
  .array(vendoredFolderSchema.extend({ versionAtBase: z.string().min(1) }))
  .min(1);

export const mapVendoredToFaults = (
  vendored: readonly VendoredFolder[],
): readonly VendoredFault[] =>
  mapValuesToRepeated(vendored.map(({ folder }) => folder)).map((folder) => ({
    kind: "vendored-folder-listed-twice",
    folder,
  }));

const vendoredSettingSchema = z.object({ vendored: vendoredWireSchema });

export const mapSettingsTextToVendored = (request: {
  readonly text: string;
}): readonly VendoredFolder[] => {
  const document = mapTextToJson(request);
  if (document.outcome === "failed") return [];
  const read = vendoredSettingSchema.safeParse(document.value);
  return read.success ? read.data.vendored : [];
};
