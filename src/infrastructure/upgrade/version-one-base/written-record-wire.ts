import type { z } from "zod";

import type { WrittenRecord } from "../../../domain/records/upgrade/records-mapping.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import type {
  carriedAuthorisedLocationWireSchema,
  debtWireSchema,
} from "../../hone-records-folder/records-wire.ts";

type Assert<Condition extends true> = Condition;

export type WrittenRecordMatchesWire = Assert<
  Equal<
    DeepReadonly<
      | Omit<z.input<typeof debtWireSchema>, "findings" | "held">
      | z.input<typeof carriedAuthorisedLocationWireSchema>
    >,
    WrittenRecord
  >
>;
