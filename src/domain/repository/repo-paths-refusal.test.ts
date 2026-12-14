import { expect, it } from "vitest";

import { createRepoPathsRefusalDetail } from "./repo-paths-refusal.ts";

it("names each text that is not a repo path, in written order", () => {
  const texts = { outside: "/repo/records", settings: "hone.config.json", parent: "../a.ts" };

  const detail = createRepoPathsRefusalDetail({ texts });

  expect(detail).toBe("/repo/records, ../a.ts: not a repo-relative path");
});
