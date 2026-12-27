import type { VersionTwoNamesFault } from "../../language-layer/upgrade/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../../records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { VersionOneNamesFault } from "../../rule-set/upgrade/version-one-names-fault.ts";
import type { VersionOneSettingsFault } from "../../settings/upgrade/selection/version-one-settings-fault.ts";

export type VersionOneMalformedDetail =
  | {
      readonly kind: "version-one-settings";
      readonly faults: readonly VersionOneSettingsFault[];
    }
  | { readonly kind: "exceptions-file"; readonly faults: readonly ExceptionsFileFault[] }
  | { readonly kind: "version-two-names"; readonly faults: readonly VersionTwoNamesFault[] };

export type VersionOneNamesMalformed = {
  readonly kind: "version-one-names";
  readonly faults: readonly VersionOneNamesFault[];
};
