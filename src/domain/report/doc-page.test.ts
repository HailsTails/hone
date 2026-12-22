import { describe, expect, it } from "vitest";

import { TOOL_IDENTITY } from "../rule-set/tool-identity.ts";
import { DOC_PAGES, mapDocPageToText } from "./doc-page.ts";

describe("mapDocPageToText", () => {
  it("names the page by its path in the package", () => {
    const page = DOC_PAGES.eslintChecks;

    const text = mapDocPageToText({ page });

    expect(text).toEqual(expect.stringMatching(/^docs\/eslint-checks\.md /));
    expect(text).toEqual(expect.stringContaining(TOOL_IDENTITY.packageName));
  });
});
