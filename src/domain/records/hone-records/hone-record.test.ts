import { expect, it } from "vitest";

import { AUTHORISED_LOCATION_LACKS } from "./hone-record.ts";

it("lists what an authorised location carried from version 1 lacks", () => {
  expect(AUTHORISED_LOCATION_LACKS).toEqual(["case", "owes", "whyChain"]);
});
