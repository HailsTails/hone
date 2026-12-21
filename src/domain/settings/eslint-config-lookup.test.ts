import { expect, it } from "vitest";

import { ESLINT_CONFIG_LOOKUPS } from "./eslint-config-lookup.ts";

it("lists where ESLint looks for a team's config", () => {
  expect(ESLINT_CONFIG_LOOKUPS).toEqual(["nearest-to-file", "repository-root"]);
});
