import { describe, expect, it } from "vitest";

import { createCommit, isCommit } from "./commit.ts";

describe("commits", () => {
  it("builds a commit from a complete lowercase commit name", () => {
    expect(createCommit("0123456789abcdef0123456789abcdef01234567")).toEqual({
      outcome: "ok",
      value: "0123456789abcdef0123456789abcdef01234567",
    });
  });

  it.each([
    "0123456789abcdef0123456789abcdef01234567",
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  ])("accepts %s", (text) => {
    expect(isCommit(text)).toBe(true);
  });

  it.each([
    "",
    "0123456",
    "0123456789ABCDEF0123456789ABCDEF01234567",
    "0123456789abcdef0123456789abcdef0123456",
    "0123456789abcdef0123456789abcdef01234567\n",
    "origin/main",
  ])("refuses %j", (text) => {
    expect(isCommit(text)).toBe(false);
  });
});
