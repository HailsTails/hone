import { describe, expect, it } from "vitest";

import { temporaryDirectoryFailureSchema } from "./temporary-directory-failure-schema.ts";

describe("temporaryDirectoryFailureSchema", () => {
  it.each([
    { kind: "inside-repository" },
    { kind: "path-not-absolute", path: "tmp/hone-1" },
    { kind: "unremoved", path: "/tmp/hone-1", detail: "EBUSY" },
    { kind: "use-threw", text: "the runner stopped" },
    { kind: "parser-text", parser: "node", text: "ENOSPC" },
  ])("reads a temporary folder's failure of $kind back with its data", (failure) => {
    const parsed = temporaryDirectoryFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});
