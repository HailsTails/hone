import { expect, it } from "vitest";

import { createWrittenCount, mapDebtToInlineExceptionCounting } from "./hone-record.ts";

it.each([
  { held: undefined, counting: "inline-exceptions-uncounted" },
  { held: 0, counting: "inline-exceptions-counted" },
  { held: 1, counting: "inline-exceptions-counted" },
])(
  "reads a debt record with held $held as a count written with its inline exceptions only when it states held: $counting",
  (row) => {
    const debt = { held: row.held };

    const counting = mapDebtToInlineExceptionCounting(debt);

    expect(counting).toBe(row.counting);
  },
);

it.each([
  { inlineExceptions: 0, written: { findings: 3 } },
  { inlineExceptions: 2, written: { findings: 3, held: 2 } },
])(
  "writes a count of 3 holding $inlineExceptions inline exceptions as $written",
  ({ inlineExceptions, written }) => {
    const request = { findings: 3, inlineExceptions };

    const count = createWrittenCount(request);

    expect(count).toStrictEqual(written);
  },
);
