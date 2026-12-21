import { expect, it } from "vitest";

import { COMMANDS_AFTERWARDS } from "./checks-run-report.ts";

it("lists the commands a person runs after configuring an engine", () => {
  expect(COMMANDS_AFTERWARDS).toEqual(["project", "check"]);
});
