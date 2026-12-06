import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../node/file-system/file-system-port.ts";
import { createDefaultPathPort, createPathPort } from "../../node/path-port.ts";
import {
  linkOver,
  manifestReaderOver,
  type ManifestAt,
  type PackageManifest,
} from "./package-link.ts";

const MANIFEST: PackageManifest = { name: "@hailstails/hone", version: "1.0.0" };

const OTHER_VERSION: PackageManifest = { name: "@hailstails/hone", version: "0.9.0" };

const STORE_ROOT = "/repo/node_modules/.pnpm/@hailstails+hone@1.0.0/node_modules/@hailstails/hone";

const REPO_ROOT = "/repo";

const LINK_ROOT = "/repo/node_modules/@hailstails/hone";

const posix = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createLink = (request: {
  readonly manifestAt: ManifestAt;
  readonly installRoot: string;
  readonly repoRoot: AbsolutePath;
}) =>
  linkOver({
    path: posix,
    manifestAt: request.manifestAt,
    repoRoot: request.repoRoot,
    installRoot: absolutePathSchema.parse(request.installRoot),
  });

describe("manifestReaderOver", () => {
  const readFixtureManifest = manifestReaderOver({
    path: createDefaultPathPort({}),
    fileText: createDefaultFileTextPort({}),
  });

  it("reads the name and version from the package.json in the folder", () => {
    const manifest = readFixtureManifest({
      root: `${import.meta.dirname}/package-manifests/complete`,
    });

    expect(manifest).toEqual(MANIFEST);
  });

  it("reads nothing from a folder with no package.json", () => {
    const manifest = readFixtureManifest({
      root: `${import.meta.dirname}/package-manifests/absent`,
    });

    expect(manifest).toBeUndefined();
  });

  it("reads nothing from a package.json holding an empty object", () => {
    const manifest = readFixtureManifest({
      root: `${import.meta.dirname}/package-manifests/empty-object`,
    });

    expect(manifest).toBeUndefined();
  });

  it("reads nothing from a package.json without a version", () => {
    const manifest = readFixtureManifest({
      root: `${import.meta.dirname}/package-manifests/without-version`,
    });

    expect(manifest).toBeUndefined();
  });
});

describe("linkOver", () => {
  it("links the running install to the repository's node_modules entry when that entry holds the same package manifest", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const manifestAt = vi
      .fn<ManifestAt>()
      .mockReturnValueOnce(MANIFEST)
      .mockReturnValueOnce(MANIFEST);

    const link = createLink({ manifestAt, installRoot: STORE_ROOT, repoRoot: repoRoot.value });

    expect({
      link,
      read: manifestAt.mock.calls,
    }).toEqual({
      link: { kind: "linked", installRoot: STORE_ROOT, linkRoot: LINK_ROOT },
      read: [[{ root: STORE_ROOT }], [{ root: LINK_ROOT }]],
    });
  });

  it("links without reading when the install already runs from the repository's node_modules entry", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const manifestAt = vi.fn<ManifestAt>();

    const link = createLink({ manifestAt, installRoot: LINK_ROOT, repoRoot: repoRoot.value });

    expect({
      link,
      read: manifestAt.mock.calls,
    }).toEqual({
      link: { kind: "linked", installRoot: LINK_ROOT, linkRoot: LINK_ROOT },
      read: [],
    });
  });

  it("leaves the install unlinked when the repository has no node_modules entry for the package", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const manifestAt = vi
      .fn<ManifestAt>()
      .mockReturnValueOnce(MANIFEST)
      .mockReturnValueOnce(undefined);

    const link = createLink({ manifestAt, installRoot: STORE_ROOT, repoRoot: repoRoot.value });

    expect({
      link,
      read: manifestAt.mock.calls,
    }).toEqual({
      link: { kind: "unlinked" },
      read: [[{ root: STORE_ROOT }], [{ root: LINK_ROOT }]],
    });
  });

  it("leaves the install unlinked when the entry holds another version", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const manifestAt = vi
      .fn<ManifestAt>()
      .mockReturnValueOnce(MANIFEST)
      .mockReturnValueOnce(OTHER_VERSION);

    const link = createLink({ manifestAt, installRoot: STORE_ROOT, repoRoot: repoRoot.value });

    expect({
      link,
      read: manifestAt.mock.calls,
    }).toEqual({
      link: { kind: "unlinked" },
      read: [[{ root: STORE_ROOT }], [{ root: LINK_ROOT }]],
    });
  });

  it("leaves the install unlinked, without reading the entry, when the running install's manifest cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const manifestAt = vi.fn<ManifestAt>().mockReturnValueOnce(undefined);

    const link = createLink({ manifestAt, installRoot: STORE_ROOT, repoRoot: repoRoot.value });

    expect({
      link,
      read: manifestAt.mock.calls,
    }).toEqual({
      link: { kind: "unlinked" },
      read: [[{ root: STORE_ROOT }]],
    });
  });
});
