import { describe, expect, it } from "vitest";

import { type DocSection, mapDocSectionToText } from "./doc-section.ts";

describe("mapDocSectionToText", () => {
  it("names the page and the section's heading", () => {
    const section: DocSection = { page: "MIGRATING.md", heading: "Moving off `waivedClauses`" };

    const text = mapDocSectionToText({ section });

    expect(text).toEqual(expect.stringMatching(/Moving off `waivedClauses`.*MIGRATING\.md/));
  });
});
