import { assert, describe, expect, it } from "vitest";

import { mapTextToJson, parsedJson } from "./parsed-json.ts";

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

describe("parsedJson", () => {
  it("reads JSON text", () => {
    const json = parsedJson({ text: '{"version":"1.0.0"}' });

    expect(json).toEqual({
      outcome: "ok",
      value: { version: "1.0.0" },
    });
  });

  it("fails with the parser's message alone for text that is not JSON", () => {
    const text = '{"name":hone}';
    const read = mapTextToJson({ text });
    assert(read.outcome === "failed");

    const json = parsedJson({ text });

    expect(json).toEqual({ outcome: "failed", error: read.error.text });
  });
});
