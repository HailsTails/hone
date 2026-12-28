import { expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { findWalkerPiecesMissingOutsideScopeExample } from "./walker-scope-conformance.ts";

it("ships an allow example outside each declared Walker scope", () => {
  const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../..`);

  const missing = findWalkerPiecesMissingOutsideScopeExample(installRoot);

  expect(missing).toEqual({ outcome: "ok", value: [] });
});
