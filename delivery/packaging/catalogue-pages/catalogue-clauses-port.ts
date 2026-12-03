import type { VersionTwoLoadFailure } from "../../../src/domain/report/load-failure.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { PieceSights } from "../../../src/infrastructure/content-files/rule-sets/installed-pieces.ts";
import type { VersionOneNames } from "../../../src/infrastructure/disciplines-file/version-one-names.ts";

export type CatalogueClausesPort = {
  readonly read: (request: {
    readonly names: VersionOneNames;
  }) => Result<PieceSights, VersionTwoLoadFailure>;
};
