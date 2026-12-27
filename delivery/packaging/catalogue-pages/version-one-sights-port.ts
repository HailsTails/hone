import type { CatalogueReadFailure } from "../../../src/domain/language-layer/catalogue-failure.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { ReadCheckForms } from "../../../src/infrastructure/content-files/item-folders/item-document.ts";
import type { SightedClause } from "../../../src/infrastructure/upgrade/version-one-names/clause-sight-wire.ts";
import type { VersionOneNames } from "../../../src/infrastructure/upgrade/version-one-names/version-one-names.ts";

export type VersionOneSightsPort = {
  readonly read: (request: {
    readonly names: VersionOneNames;
  }) => Result<readonly SightedClause[], CatalogueReadFailure>;
  readonly readCheckForms: ReadCheckForms;
};
