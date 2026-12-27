import { describe, expect, it } from "vitest";

import { mapRemoteTagsRefusalToFields } from "./remote-tags-refusal-text.ts";

describe("mapRemoteTagsRefusalToFields", () => {
  it("names the line it cannot read", () => {
    const refusal = { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" } as const;

    const fields = mapRemoteTagsRefusalToFields({ refusal });

    expect(fields).toEqual([expect.stringMatching(/"v0\.1\.0-pre\.6"/u)]);
  });

  it("escapes an invisible control in the line it names", () => {
    const refusal = { kind: "remote-tag-line-unread", line: "v0.1.0\u202E" } as const;

    const fields = mapRemoteTagsRefusalToFields({ refusal });

    expect(fields).toEqual([expect.stringMatching(/"v0\.1\.0\\u202e"/u)]);
  });
});
