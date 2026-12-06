import { describe, expect, it } from "vitest";

import { createEdition } from "./create-edition.ts";

describe("createEdition", () => {
  it.each(["1", "2", "10", "123"] as const)("builds edition %s from its text", (text) => {
    const edition = createEdition(text);

    expect(edition).toEqual({ outcome: "ok", value: text });
  });
});
