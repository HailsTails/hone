import { assert, describe, expect, it } from "vitest";

import { sourceCaseSchema } from "./rule-sets/rule-set-documents.ts";
import { mapZodErrorToText } from "./zod-text.ts";

describe("mapZodErrorToText", () => {
  it("tags Zod's own words for an error, naming the field it refused, as Zod's parser text", () => {
    const parsed = sourceCaseSchema.safeParse({
      name: "a",
      fileName: "a.ts",
      source: "",
      expectedLines: "none",
    });
    assert(!parsed.success);

    const text = mapZodErrorToText({ error: parsed.error });

    expect(text).toEqual({
      kind: "parser-text",
      parser: "zod",
      text: expect.stringMatching(/\bexpectedLines\b/u),
    });
  });
});
