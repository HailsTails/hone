import { assert, describe, expect, it, vi } from "vitest";

import type { PackageManifestPort } from "../../src/application/ports/host/package-manifest-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { InstalledCommandPort } from "./installed-command-port.ts";
import type { LockfilesPort } from "./lockfiles-port.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";
import type { TargetInstallPort } from "./target-install-port.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import { writeSideInstall } from "./write-side-install.ts";

describe("writeSideInstall", () => {
  it("installs the side's tarball into its install worktree carrying the changes tree", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/h.tgz");
    assert(headTarball.outcome === "ok");
    const copiesWrite = vi
      .fn<TargetCopyPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const treesWrite = vi
      .fn<TargetTreePort["write"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const pnpm = vi
      .fn<TargetInstallPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    writeSideInstall({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: head.value }),
          write: copiesWrite,
        },
        trees: { write: treesWrite },
        lockfiles: {
          read: vi
            .fn<LockfilesPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: ["pnpm-lock.yaml"] }),
        },
        installers: { pnpm: { write: pnpm }, bun: { write: vi.fn<TargetInstallPort["write"]>() } },
        installedCommands: {
          read: vi
            .fn<InstalledCommandPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: headEntry.value }),
        },
        resolutions: {
          read: vi
            .fn<PackageManifestPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "/work/head/node_modules/hone" }),
        },
      },
      repo: repoRoot.value,
      side: "head",
      tarball: headTarball.value,
      tree: "4b825dc6",
    });

    expect({
      copied: copiesWrite.mock.calls,
      trees: treesWrite.mock.calls,
      installed: pnpm.mock.calls,
    }).toEqual({
      copied: [[{ repo: "/work/large-repo", directory: "/work/head" }]],
      trees: [[{ copy: "/work/head", tree: "4b825dc6" }]],
      installed: [[{ directory: "/work/head", tarball: "/work/h.tgz" }]],
    });
  });

  it("gives the install worktree, its installed command and the Hone it resolves to", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/h.tgz");
    assert(headTarball.outcome === "ok");
    const resolutionsRead = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "/work/head/node_modules/.pnpm/hone/package.json" });

    const install = writeSideInstall({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: head.value }),
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        trees: {
          write: vi.fn<TargetTreePort["write"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        lockfiles: {
          read: vi
            .fn<LockfilesPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: ["bun.lock"] }),
        },
        installers: {
          pnpm: { write: vi.fn<TargetInstallPort["write"]>() },
          bun: {
            write: vi
              .fn<TargetInstallPort["write"]>()
              .mockReturnValue({ outcome: "ok", value: null }),
          },
        },
        installedCommands: {
          read: vi
            .fn<InstalledCommandPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: headEntry.value }),
        },
        resolutions: { read: resolutionsRead },
      },
      repo: repoRoot.value,
      side: "head",
      tarball: headTarball.value,
      tree: "4b825dc6",
    });

    expect({ install, resolvedFrom: resolutionsRead.mock.calls }).toEqual({
      install: {
        directories: ["/work/head"],
        install: {
          outcome: "ok",
          value: {
            directory: "/work/head",
            command: "/work/head/hone.js",
            resolvedHone: "/work/head/node_modules/.pnpm/hone/package.json",
          },
        },
      },
      resolvedFrom: [[{ packageName: "@hailstails/hone", folder: "/work/head" }]],
    });
  });

  it("refuses for the side, keeping its worktree to remove, when its lockfile is unsupported", () => {
    const baseline = createAbsoluteRoot("/work/baseline");
    assert(baseline.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const baselineTarball = createAbsoluteRoot("/work/b.tgz");
    assert(baselineTarball.outcome === "ok");

    const install = writeSideInstall({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baseline.value }),
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        trees: {
          write: vi.fn<TargetTreePort["write"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        lockfiles: {
          read: vi
            .fn<LockfilesPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: ["package-lock.json"] }),
        },
        installers: {
          pnpm: { write: vi.fn<TargetInstallPort["write"]>() },
          bun: { write: vi.fn<TargetInstallPort["write"]>() },
        },
        installedCommands: { read: vi.fn<InstalledCommandPort["read"]>() },
        resolutions: { read: vi.fn<PackageManifestPort["read"]>() },
      },
      repo: repoRoot.value,
      side: "baseline",
      tarball: baselineTarball.value,
      tree: "4b825dc6",
    });

    expect(install).toEqual({
      directories: ["/work/baseline"],
      install: {
        outcome: "failed",
        error: {
          side: "baseline",
          failure: { kind: "lockfile-unsupported", lockfile: "package-lock.json" },
        },
      },
    });
  });

  it("claims no worktree to remove, and installs nothing, when git refuses its worktree", () => {
    const baseline = createAbsoluteRoot("/work/baseline");
    assert(baseline.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const baselineTarball = createAbsoluteRoot("/work/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const treesWrite = vi.fn<TargetTreePort["write"]>();

    const install = writeSideInstall({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baseline.value }),
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-uncopied",
              command: { kind: "exited", status: 128, output: "fatal: already exists" },
            },
          }),
        },
        trees: { write: treesWrite },
        lockfiles: { read: vi.fn<LockfilesPort["read"]>() },
        installers: {
          pnpm: { write: vi.fn<TargetInstallPort["write"]>() },
          bun: { write: vi.fn<TargetInstallPort["write"]>() },
        },
        installedCommands: { read: vi.fn<InstalledCommandPort["read"]>() },
        resolutions: { read: vi.fn<PackageManifestPort["read"]>() },
      },
      repo: repoRoot.value,
      side: "baseline",
      tarball: baselineTarball.value,
      tree: "4b825dc6",
    });

    expect({ install, written: treesWrite.mock.calls }).toEqual({
      install: {
        directories: [],
        install: {
          outcome: "failed",
          error: {
            side: "baseline",
            failure: {
              kind: "target-uncopied",
              command: { kind: "exited", status: 128, output: "fatal: already exists" },
            },
          },
        },
      },
      written: [],
    });
  });
});
