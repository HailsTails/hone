import { describe, expect, it } from "vitest";

import { createAbsoluteRoot, isAbsolutePath } from "./absolute-path.ts";

describe("isAbsolutePath", () => {
  it.each(["/x/y", "C:\\x", "C:/x", "\\\\host\\share\\a"])("accepts %j", (text) => {
    const verdict = isAbsolutePath(text);

    expect(verdict).toBe(true);
  });

  it.each(["", "x/y", "./x", "x\\y", "C:x"])("refuses %j", (text) => {
    const verdict = isAbsolutePath(text);

    expect(verdict).toBe(false);
  });
});

describe("createAbsoluteRoot", () => {
  it("builds an absolute root from POSIX root text written in code", () => {
    const root = createAbsoluteRoot("/repo");

    expect(root).toEqual({ outcome: "ok", value: "/repo" });
  });

  it("builds an absolute root from drive root text written in code", () => {
    const root = createAbsoluteRoot("C:\\repo");

    expect(root).toEqual({ outcome: "ok", value: "C:\\repo" });
  });

  it("builds an absolute root from share root text written in code", () => {
    const root = createAbsoluteRoot("\\\\host\\share\\repo");

    expect(root).toEqual({ outcome: "ok", value: "\\\\host\\share\\repo" });
  });
});
