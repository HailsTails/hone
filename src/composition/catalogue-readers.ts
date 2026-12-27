import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { BoundCatalogueOf } from "../application/ports/symptom-catalogue-repository.ts";
import { createBoundCatalogueReader } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { readVersionOneAdditions } from "../infrastructure/upgrade/version-one-clauses/version-one-additions.ts";

export const createCatalogueReader = (request: {
  readonly directory: DirectoryPort;
}): BoundCatalogueOf =>
  createBoundCatalogueReader({
    directory: request.directory,
    readAdditions: readVersionOneAdditions,
  });
