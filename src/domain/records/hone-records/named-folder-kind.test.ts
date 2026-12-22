import { expect, it } from "vitest";

import { NAMED_FOLDER_KINDS } from "./named-folder-kind.ts";

it("lists the records folders that hold a file for each symptom or recipe", () => {
  expect(NAMED_FOLDER_KINDS).toEqual(["authorised-locations", "debt", "deviations"]);
});
