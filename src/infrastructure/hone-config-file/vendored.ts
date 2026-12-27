import { z } from "zod";

import type { VendoredFault } from "../../domain/settings/settings-fault.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import { literalRepoPathSchema } from "../hone-records-folder/repo-path.ts";
import { mapValuesToRepeated } from "./repeated-values.ts";

export const vendoredWireSchema = z
  .array(
    z.strictObject({
      folder: literalRepoPathSchema,
      outsideParty: z.string().min(1),
      version: z.string().min(1),
    }),
  )
  .min(1);

export const mapVendoredToFaults = (
  vendored: readonly VendoredFolder[],
): readonly VendoredFault[] =>
  mapValuesToRepeated(vendored.map(({ folder }) => folder)).map((folder) => ({
    kind: "vendored-folder-listed-twice",
    folder,
  }));
