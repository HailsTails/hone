import { expect, it } from "vitest";

import { CONSUMER_PROOF, EVERY_FILE, SOURCE_FILES } from "./repository-areas.ts";

it.each([
  { area: EVERY_FILE, file: "README.md" },
  { area: SOURCE_FILES, file: "src/hone.ts" },
  { area: CONSUMER_PROOF, file: "delivery/install-proof/consumer-proof/run.ts" },
])("holds $file in $area", ({ area, file }) => {
  const held = area.test(file);

  expect(held).toBe(true);
});

it.each([
  { area: SOURCE_FILES, file: "delivery/src/run.ts" },
  { area: SOURCE_FILES, file: "srcs/run.ts" },
  { area: CONSUMER_PROOF, file: "delivery/install-proof/consumer-proofs/run.ts" },
  { area: CONSUMER_PROOF, file: "src/delivery/install-proof/consumer-proof/run.ts" },
])("leaves $file out of $area", ({ area, file }) => {
  const held = area.test(file);

  expect(held).toBe(false);
});
