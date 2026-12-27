import { describe, expect, it } from "vitest";

import { createDisciplineId } from "./create-discipline-id.ts";

describe("createDisciplineId", () => {
  it.each(["CD-14", "CD-2", "ABC-1", "ABCD-10", "CD-14a"] as const)(
    "builds discipline id %s from its text",
    (text) => {
      const built = createDisciplineId(text);

      expect(built).toEqual({ outcome: "ok", value: text });
    },
  );
});
