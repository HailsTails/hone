import { describe, expect, it } from "vitest";

import { mapFilesToTargetPackageManager, SUPPORTED_LOCKFILES } from "./target-package-manager.ts";

describe("mapFilesToTargetPackageManager", () => {
  it("installs with bun when the target locks with bun", () => {
    const files = ["package.json", "bun.lock"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({ outcome: "ok", value: "bun" });
  });

  it("installs with bun when the target locks with bun's binary lockfile", () => {
    const files = ["package.json", "bun.lockb"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({ outcome: "ok", value: "bun" });
  });

  it("installs with pnpm when the target locks with pnpm", () => {
    const files = ["pnpm-lock.yaml", "package.json"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({ outcome: "ok", value: "pnpm" });
  });

  it("prefers pnpm when the target holds both lockfiles", () => {
    const files = ["bun.lock", "pnpm-lock.yaml"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({ outcome: "ok", value: "pnpm" });
  });

  it("names an npm lockfile it refuses", () => {
    const files = ["package.json", "package-lock.json"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({
      outcome: "failed",
      error: { kind: "lockfile-unsupported", lockfile: "package-lock.json" },
    });
  });

  it("names the lockfile as missing when the target has none", () => {
    const files = ["package.json"];

    const manager = mapFilesToTargetPackageManager({ files });

    expect(manager).toEqual({ outcome: "failed", error: { kind: "lockfile-missing" } });
  });

  it("names every lockfile it accepts, in the order it prefers them", () => {
    const preferred = ["pnpm-lock.yaml", "bun.lock", "bun.lockb"];

    const named = SUPPORTED_LOCKFILES;

    expect(named).toEqual(preferred);
  });
});
