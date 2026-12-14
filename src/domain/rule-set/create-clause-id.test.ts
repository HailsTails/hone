import { describe, expect, it } from "vitest";

import { createClauseId } from "./create-clause-id.ts";

describe("createClauseId", () => {
  it.each(["class-syntax", "a", "cast-expressions2"] as const)(
    "builds clause id %s from its text",
    (text) => {
      const built = createClauseId(text);

      expect(built).toEqual({ outcome: "ok", value: text });
    },
  );
});
