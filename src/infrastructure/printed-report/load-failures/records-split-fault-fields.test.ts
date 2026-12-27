import { describe, expect, it } from "vitest";

import type { RecordsSplitFault } from "../../../domain/records/discipline-exceptions/exceptions-file-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { RECORDS_SPLIT_FAULT_FIELDS } from "./records-split-fault-fields.ts";

describe("RECORDS_SPLIT_FAULT_FIELDS", () => {
  it.each<{ readonly fault: RecordsSplitFault; readonly carried: RegExp }>([
    {
      fault: { kind: "clause-without-discipline", index: 4, clause: "CD-9 ninth" },
      carried: /^exceptions\.4\.clause "CD-9 ninth" /u,
    },
    {
      fault: { kind: "keys-without-place", keys: ["$schema", "notes"] },
      carried: / "\$schema", "notes" /u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: RECORDS_SPLIT_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });
});
