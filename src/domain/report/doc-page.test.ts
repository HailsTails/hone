import { describe, expect, it } from "vitest";

import { TOOL_IDENTITY } from "../rule-set/tool-identity.ts";
import { mapDocPageToText } from "./doc-page.ts";

describe("mapDocPageToText", () => {
  it("names the page by its path in the package", () => {
    const page = "docs/a-topic.md";

    const text = mapDocPageToText({ page });

    expect(text).toEqual(expect.stringMatching(/^docs\/a-topic\.md /));
    expect(text).toEqual(expect.stringContaining(TOOL_IDENTITY.packageName));
  });
});
