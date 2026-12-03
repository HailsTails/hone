import { describe, expect, it } from "vitest";

import { createDefaultPackageLocationPort } from "./package-location-port.ts";

const port = createDefaultPackageLocationPort({
  installRoot: "/given/install",
  installForm: "package",
});

describe("createDefaultPackageLocationPort", () => {
  it("names the install root and form it is given", () => {
    expect({ installRoot: port.installRoot, installForm: port.installForm }).toEqual({
      installRoot: "/given/install",
      installForm: "package",
    });
  });

  it("locates a package as the file node resolves from the core install", () => {
    expect(port.locate({ packageName: "zod" })).toEqual({
      outcome: "ok",
      value: expect.stringMatching(/[\\/]zod[\\/]index\.js$/),
    });
  });

  it("reports a package that resolves to no file, such as a node builtin, as not a file URL instead of a path", () => {
    expect(port.locate({ packageName: "node:fs" })).toEqual({
      outcome: "failed",
      error: { kind: "not-a-file-url", url: "node:fs", detail: "the text is not a file: URL" },
    });
  });

  it("throws node's module-not-found error naming the package when nothing resolves", () => {
    expect(() => port.locate({ packageName: "hone-absent-package" })).toThrow(
      expect.objectContaining({
        code: "ERR_MODULE_NOT_FOUND",
        message: expect.stringContaining("'hone-absent-package'"),
      }),
    );
  });
});
