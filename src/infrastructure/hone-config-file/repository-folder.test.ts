import { describe, expect, it } from "vitest";

import { repositoryFolderSchema } from "./repository-folder.ts";

describe("repositoryFolderSchema", () => {
  it("reads a repository path", () => {
    const read = repositoryFolderSchema.safeParse("packages/web");

    expect(read).toEqual({ success: true, data: "packages/web" });
  });

  it("reads . as the repository root", () => {
    const read = repositoryFolderSchema.safeParse(".");

    expect(read).toEqual({ success: true, data: "." });
  });

  it.each(["packages/*", "../web", "/web"])("refuses %s", (text) => {
    const read = repositoryFolderSchema.safeParse(text);

    expect(read.success).toBe(false);
  });
});
