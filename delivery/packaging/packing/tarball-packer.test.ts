import { describe, expect, it, vi } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { PackagePackerPort } from "./package-packer-port.ts";
import { createTarballPacker } from "./tarball-packer.ts";

describe("createTarballPacker", () => {
  it("packs into the work root's build and tarball folders and names the tarball", async () => {
    const packer: PackagePackerPort = {
      pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          built: { outputRoot: "/work/package-build", files: ["package.json"] },
          tarball: "/work/package-tarball/hone-0.0.0.tgz",
        },
      }),
    };
    const tarballPacker = createTarballPacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      packer,
    });

    const tarball = await tarballPacker.pack({ packageRoot: "/package", workRoot: "/work" });
    const packed = vi.mocked(packer.pack).mock.calls;

    expect({ tarball, packed }).toEqual({
      tarball: { outcome: "ok", value: "/work/package-tarball/hone-0.0.0.tgz" },
      packed: [
        [
          {
            packageRoot: "/package",
            outputRoot: "/work/package-build",
            packDestination: "/work/package-tarball",
          },
        ],
      ],
    });
  });

  it("fails with the packer's failure", async () => {
    const tarballPacker = createTarballPacker({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      packer: {
        pack: vi.fn<PackagePackerPort["pack"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "tarballs-not-one", destination: "/work/tarball", count: 0 },
        }),
      },
    });

    const tarball = await tarballPacker.pack({ packageRoot: "/package", workRoot: "/work" });

    expect(tarball).toEqual({
      outcome: "failed",
      error: { kind: "tarballs-not-one", destination: "/work/tarball", count: 0 },
    });
  });
});
