import { expect, it } from "vitest";

import { createWrittenRepoPath } from "./written-repo-path.ts";

it("gives the repository path of the text it is handed", () => {
  const path = createWrittenRepoPath("config/hone.config.json");

  expect(path).toEqual({ outcome: "ok", value: "config/hone.config.json" });
});
