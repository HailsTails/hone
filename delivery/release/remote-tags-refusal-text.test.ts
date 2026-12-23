import { describe, expect, it } from "vitest";

import { mapRemoteTagsRefusalToFields } from "./remote-tags-refusal-text.ts";

describe("mapRemoteTagsRefusalToFields", () => {
  it("names the line it cannot read", () => {
    const fields = mapRemoteTagsRefusalToFields({
      refusal: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" },
    });

    expect(fields).toEqual([
      'cannot read the remote\'s tags: "v0.1.0-pre.6" is not a git ls-remote tag line',
    ]);
  });
});
