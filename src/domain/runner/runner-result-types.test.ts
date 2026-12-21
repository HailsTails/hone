import { expect, it } from "vitest";

import {
  PROJECTION_WRITE_EFFECTS,
  STALE_PROJECTION_STATES,
  UNREADABLE_SCRIPT_FORMS,
} from "./runner-result-types.ts";

it("lists the script forms whose options a run cannot read", () => {
  expect(UNREADABLE_SCRIPT_FORMS).toEqual(["here-document", "command-substitution"]);
});

it("lists the projection states that need the projection written again", () => {
  expect(STALE_PROJECTION_STATES).toEqual(["missing", "out-of-date"]);
});

it("lists what projecting did to each file", () => {
  expect(PROJECTION_WRITE_EFFECTS).toEqual(["written", "unchanged", "removed", "left-in-place"]);
});
