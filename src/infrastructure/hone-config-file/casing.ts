import { z } from "zod";

import {
  FILE_CASINGS,
  type FolderCasing,
  IDENTIFIER_CASINGS,
  IDENTIFIER_KINDS,
  mapFolderCasingToChoice,
} from "../../domain/settings/casing.ts";
import type { CasingFault } from "../../domain/settings/settings-fault.ts";
import { mapValuesToRepeated } from "./repeated-values.ts";
import { repositoryFolderSchema } from "./repository-folder.ts";

const folderCasingSchema = z.strictObject({
  folders: z.array(repositoryFolderSchema).min(1),
  files: z.array(z.enum(FILE_CASINGS)).min(1).exactOptional(),
  identifiers: z
    .partialRecord(z.enum(IDENTIFIER_KINDS), z.array(z.enum(IDENTIFIER_CASINGS)).min(1))
    .exactOptional(),
});

export const casingWireSchema = z.array(folderCasingSchema).min(1);

export const mapCasingToFaults = (casing: readonly FolderCasing[]): readonly CasingFault[] => [
  ...mapValuesToRepeated(casing.flatMap(({ folders }) => folders)).map((folder): CasingFault => ({
    kind: "casing-folder-listed-twice",
    folder,
  })),
  ...casing
    .filter((entry) => mapFolderCasingToChoice(entry) === "unchosen")
    .map(({ folders }): CasingFault => ({ kind: "casing-unchosen", folders })),
];
