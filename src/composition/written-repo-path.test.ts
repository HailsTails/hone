import { expect, it } from "vitest";

import { createWrittenRepoPath, createWrittenRepoPaths } from "./written-repo-path.ts";

it("gives the repository path of the text it is handed", () => {
  const path = createWrittenRepoPath("config/hone.config.json");

  expect(path).toEqual({ outcome: "ok", value: "config/hone.config.json" });
});

it("preserves each named tool path", () => {
  const files = { settings: "hone.config.json", records: "hone-records" };

  const paths = createWrittenRepoPaths(files);

  expect(paths).toEqual({ outcome: "ok", value: files });
});

it("reports the invalid tool path in a group of repository paths", () => {
  const texts = { settings: "hone.config.json", outside: "/repo/records" };

  const refused = createWrittenRepoPaths(texts);

  expect(refused).toEqual({
    outcome: "failed",
    error: {
      kind: "unexpected-error",
      detail: "/repo/records: not a repo-relative path",
    },
  });
});
