import { describe, expect, it } from "vitest";

import { installRootCauseSchema } from "./install-root-cause-schema.ts";

describe("installRootCauseSchema", () => {
  it.each([
    { kind: "entry-unresolved", detail: "not a file URL" },
    { kind: "root-not-absolute", foldersAbove: 3 },
  ])("reads an install root's cause of $kind back with its data", (cause) => {
    const parsed = installRootCauseSchema.safeParse(cause);

    expect(parsed).toEqual({ success: true, data: cause });
  });
});
