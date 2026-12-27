import { describe, expect, it } from "vitest";

import { mapFailureToText } from "../load-failures/failure-fields-table.ts";
import { RECORDS_SPLIT_FAULT_FIELDS } from "./records-split-fault-fields.ts";

describe("RECORDS_SPLIT_FAULT_FIELDS", () => {
  it.each([
    {
      fault: { kind: "clause-without-discipline", index: 4, clause: "CD-9 ninth" },
      carried: /^exceptions\.4\.clause "CD-9 ninth" /u,
    },
    {
      fault: { kind: "keys-without-place", keys: ["$schema", "notes"] },
      carried: / "\$schema", "notes" /u,
    },
  ] as const)("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: RECORDS_SPLIT_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(carried);
  });
});
