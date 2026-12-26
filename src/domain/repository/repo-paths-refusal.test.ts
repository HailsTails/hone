import { expect, it } from "vitest";

import { createRepoPathsRefusalDetail } from "./repo-paths-refusal.ts";

it("names each text that is not a repo path, in written order", () => {
  const invalidPaths = ["/repo/records", "../a.ts"];

  const detail = createRepoPathsRefusalDetail({ invalidPaths });

  expect(detail).toBe("/repo/records, ../a.ts: not a repo-relative path");
});
