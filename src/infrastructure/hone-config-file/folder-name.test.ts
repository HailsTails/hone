import { describe, expect, it } from "vitest";

import { folderNameSchema } from "./folder-name.ts";

describe("folderNameSchema", () => {
  it("reads one folder's name", () => {
    const read = folderNameSchema.safeParse("__tests__");

    expect(read).toEqual({ success: true, data: "__tests__" });
  });

  it.each(["web/__tests__", ""])("refuses %j, which is not one folder's name", (text) => {
    const read = folderNameSchema.safeParse(text);

    expect(read.success).toBe(false);
  });
});
