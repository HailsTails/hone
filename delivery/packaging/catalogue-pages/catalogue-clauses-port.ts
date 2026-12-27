import type { CatalogueReadFailure } from "../../../src/domain/language-layer/catalogue-failure.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ReadCheckForms } from "../../../src/infrastructure/content-files/item-folders/item-document.ts";
import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import type { VersionOneNames } from "../../../src/infrastructure/upgrade/version-one-names/version-one-names.ts";

export type CatalogueClausesPort = {
  readonly read: (request: {
    readonly names: VersionOneNames;
  }) => Result<CatalogueFile["clauses"], CatalogueReadFailure>;
  readonly readCheckForms: ReadCheckForms;
};
