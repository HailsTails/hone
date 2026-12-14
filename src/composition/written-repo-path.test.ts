import { expect, it } from "vitest";

import { createWrittenRepoPath, createWrittenRepoPathsRefused } from "./written-repo-path.ts";

it("gives the repository path of the text it is handed", () => {
  const path = createWrittenRepoPath("config/hone.config.json");

  expect(path).toEqual({ outcome: "ok", value: "config/hone.config.json" });
});

it("refuses as an unexpected error when a text is not a repository path", () => {
  const texts = { settings: "hone.config.json", outside: "/repo/records", parent: "../a.ts" };

  const refused = createWrittenRepoPathsRefused({ texts });

  expect(refused).toEqual({
    outcome: "failed",
    error: {
      kind: "unexpected-error",
      detail: expect.any(String),
    },
  });
});
