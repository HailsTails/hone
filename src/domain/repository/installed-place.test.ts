import { assert, expect, it } from "vitest";

import { mapRepoPathToPlace } from "./installed-place.ts";
import { createRepoPath } from "./repo-path.ts";

it.each([
  { file: "node_modules/zod/index.js", place: "installed" },
  { file: "packages/app/node_modules/@acme/core/src/a.ts", place: "installed" },
  { file: "src/node_modules_list.ts", place: "repository" },
  { file: "packages/core/src/a.ts", place: "repository" },
] as const)("places $file as $place", ({ file, place }) => {
  const path = createRepoPath(file);
  assert(path.outcome === "ok");

  const placed = mapRepoPathToPlace(path.value);

  expect(placed).toBe(place);
});
