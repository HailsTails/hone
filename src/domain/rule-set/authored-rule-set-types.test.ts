import { expect, it } from "vitest";

import {
  CHECK_SCOPES,
  CHECK_SETTING_KINDS,
  CLAUSE_EXCEPTIONS,
  PIECE_MODULE_SCOPES,
} from "./authored-rule-set-types.ts";

it("lists whether a check takes exceptions", () => {
  expect(CLAUSE_EXCEPTIONS).toEqual(["allowed", "refused"]);
});

it("lists where a piece's module may sit", () => {
  expect(PIECE_MODULE_SCOPES).toEqual(["piece", "shared", "runner"]);
});

it("lists the files a check can be scoped to", () => {
  expect(CHECK_SCOPES).toEqual(["production", "tests", "unit-tests"]);
});

it("lists the kinds a check setting is declared as", () => {
  expect(CHECK_SETTING_KINDS).toEqual(["text-list", "pattern-list", "value"]);
});
