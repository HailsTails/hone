import type { FieldRefused } from "../json-values/field-refused.ts";
import type { LayersFault } from "../settings/settings-fault.ts";

export type SourceCaseFault =
  | FieldRefused
  | {
      readonly kind: "case-layers-refused";
      readonly sourceCase: string;
      readonly fault: LayersFault;
    };
