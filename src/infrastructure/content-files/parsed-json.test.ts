import { describe, expect, it } from "vitest";

import { mapTextToJson } from "./parsed-json.ts";

describe("mapTextToJson", () => {
  it("reads JSON text", () => {
    const json = mapTextToJson({ text: '{"version":"1.0.0"}' });

    expect(json).toEqual({
      outcome: "ok",
      value: { version: "1.0.0" },
    });
  });

  it("fails with the parser's message for text that is not JSON", () => {
    const json = mapTextToJson({ text: "{" });

    expect(json).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "json", text: expect.any(String) },
    });
  });
});
