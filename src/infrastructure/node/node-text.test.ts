import { describe, expect, it } from "vitest";

import { createNodeText } from "./node-text.ts";

describe("createNodeText", () => {
  it("tags what Node threw as Node's own words", () => {
    const thrown = new Error("EACCES: permission denied, mkdtemp '/tmp/hone-'");

    const text = createNodeText({ thrown });

    expect(text).toEqual({
      kind: "parser-text",
      parser: "node",
      text: "EACCES: permission denied, mkdtemp '/tmp/hone-'",
    });
  });

  it("keeps a thrown value that is not an Error as its text", () => {
    const thrown = "spawn failed";

    const text = createNodeText({ thrown });

    expect(text).toEqual({ kind: "parser-text", parser: "node", text: "spawn failed" });
  });
});
