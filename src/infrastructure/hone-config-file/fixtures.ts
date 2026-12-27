import { z } from "zod";

import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import type { FixturesFault } from "../../domain/settings/settings-fault.ts";
import { folderNameSchema } from "./folder-name.ts";
import { mapValuesToRepeated } from "./repeated-values.ts";
import { repositoryFolderSchema } from "./repository-folder.ts";

const namesFormSchema = z
  .array(folderNameSchema)
  .transform((names): readonly FolderFixtures[] =>
    names.length === 0 ? [] : [{ folders: ["."], names }],
  );

const listFormSchema = z.array(
  z
    .strictObject({
      folders: z.array(repositoryFolderSchema).min(1),
      names: z.array(folderNameSchema).optional(),
    })
    .transform(({ folders, names = [] }): FolderFixtures => ({ folders, names })),
);

const entriesSchema = z.tuple([z.record(z.string(), z.unknown())], z.unknown());

export const findFixturesSchema = (request: {
  readonly fixtures: unknown;
}): z.ZodType<readonly FolderFixtures[]> =>
  entriesSchema.safeParse(request.fixtures).success ? listFormSchema : namesFormSchema;

export const mapFixturesToFaults = (
  fixtures: readonly FolderFixtures[],
): readonly FixturesFault[] =>
  mapValuesToRepeated(fixtures.flatMap(({ folders }) => folders)).map((folder) => ({
    kind: "fixtures-folder-listed-twice",
    folder,
  }));
