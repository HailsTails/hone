import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { BoundCatalogueOf } from "../application/ports/symptom-catalogue-repository.ts";
import { createBoundCatalogueReader } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { createSettingsSourcesFactory } from "../infrastructure/hone-config-file/settings-sources.ts";
import { readVersionOneAdditions } from "../infrastructure/upgrade/version-one-clauses/version-one-additions.ts";

export const createCatalogueReader = (request: {
  readonly directory: DirectoryPort;
}): BoundCatalogueOf =>
  createBoundCatalogueReader({
    directory: request.directory,
    readAdditions: readVersionOneAdditions,
  });

export const createRuleSetSettingsSources: SettingsSourcesOf = createSettingsSourcesFactory({
  readAdditions: readVersionOneAdditions,
});
