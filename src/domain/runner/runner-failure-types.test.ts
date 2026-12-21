import { expect, it } from "vitest";

import { PEER_KINDS } from "./runner-failure-types.ts";

it("lists how a runner's peer package is depended on", () => {
  expect(PEER_KINDS).toEqual(["required", "optional"]);
});
