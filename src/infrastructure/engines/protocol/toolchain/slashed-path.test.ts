import { expect, it } from "vitest";

import { createSlashedPath } from "./slashed-path.ts";

it("joins a Windows root and a repository path with forward slashes only", () => {
  const slashed = createSlashedPath([String.raw`C:\work\repo`, "web/tsconfig.json"]);

  expect(slashed).toBe("C:/work/repo/web/tsconfig.json");
});
