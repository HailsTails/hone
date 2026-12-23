import { describe, expect, it } from "vitest";

import { mapEffectFailureToText } from "./effect-failure-text.ts";

describe("mapEffectFailureToText", () => {
  it("passes on Node's own words for an effect Node refused", () => {
    const failure = {
      kind: "parser-text",
      parser: "node",
      text: "EACCES: permission denied",
    } as const;

    const text = mapEffectFailureToText({ failure });

    expect(text).toBe("EACCES: permission denied");
  });

  it("names the path that is not absolute", () => {
    const failure = { kind: "path-not-absolute", path: "relative/proof" } as const;

    const text = mapEffectFailureToText({ failure });

    expect(text).toMatch(/^relative\/proof\b/u);
  });
});
