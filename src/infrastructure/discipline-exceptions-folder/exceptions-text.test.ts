import { describe, expect, it } from "vitest";

import { mapEntriesToRecordsText } from "./exceptions-text.ts";

describe("mapEntriesToRecordsText", () => {
  it("writes a version 1 records file holding each entry in the order given", () => {
    const text = mapEntriesToRecordsText({
      entries: [
        { kind: "file-carve-out", clause: "CD-15#loops", file: "src/a.ts", reason: "inherited" },
        { kind: "authorised-location", clause: "CD-2#casts", file: "src/b.ts", reason: "one cast" },
      ],
    });

    expect(text).toBe(`{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-15#loops",
      "file": "src/a.ts",
      "reason": "inherited"
    },
    {
      "kind": "authorised-location",
      "clause": "CD-2#casts",
      "file": "src/b.ts",
      "reason": "one cast"
    }
  ]
}
`);
  });
});
