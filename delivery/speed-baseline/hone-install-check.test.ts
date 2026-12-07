import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { mapResolvedHoneToInstallCheck } from "./hone-install-check.ts";

describe("mapResolvedHoneToInstallCheck", () => {
  it("accepts a sample whose Hone resolves to the same file as its side's install", () => {
    const headInstall = createAbsoluteRoot("/work/hone-speed-head");
    assert(headInstall.outcome === "ok");

    const check = mapResolvedHoneToInstallCheck({
      sampleResolved: "/work/hone-speed-head/node_modules/.pnpm/hone/package.json",
      installResolved: "/work/hone-speed-head/node_modules/.pnpm/hone/package.json",
      install: headInstall.value,
    });

    expect(check).toEqual({ outcome: "ok", value: null });
  });

  it("refuses a sample whose Hone resolves to a different file from its side's install", () => {
    const headInstall = createAbsoluteRoot("/work/hone-speed-head");
    assert(headInstall.outcome === "ok");

    const check = mapResolvedHoneToInstallCheck({
      sampleResolved: "/work/large-repo/node_modules/@hailstails/hone/package.json",
      installResolved: "/work/hone-speed-head/node_modules/.pnpm/hone/package.json",
      install: headInstall.value,
    });

    expect(check).toEqual({
      outcome: "failed",
      error: {
        kind: "hone-outside-install",
        resolved: "/work/large-repo/node_modules/@hailstails/hone/package.json",
        installResolved: "/work/hone-speed-head/node_modules/.pnpm/hone/package.json",
        install: "/work/hone-speed-head",
      },
    });
  });
});
