import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { BaselineCheckoutPort } from "./baseline-checkout-port.ts";
import type { HoneDependenciesPort } from "./hone-dependencies-port.ts";
import type { HonePackagePort } from "./hone-package-port.ts";
import { writeTarballs } from "./write-tarballs.ts";

describe("writeTarballs", () => {
  it("checks out and packs the baseline revision, then packs the head", () => {
    const baselineTarball = createAbsoluteRoot("/work/baseline/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/hone/h.tgz");
    assert(headTarball.outcome === "ok");
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const checkoutsWrite = vi
      .fn<BaselineCheckoutPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const packages = vi
      .fn<HonePackagePort["write"]>()
      .mockReturnValueOnce({ outcome: "ok", value: baselineTarball.value })
      .mockReturnValueOnce({ outcome: "ok", value: headTarball.value });

    const tarballs = writeTarballs({
      ports: {
        checkouts: {
          read: vi
            .fn<BaselineCheckoutPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baselineRoot.value }),
          write: checkoutsWrite,
        },
        dependencies: {
          write: vi
            .fn<HoneDependenciesPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        packages: { write: packages },
      },
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot.value,
      mode: "compare",
    });

    expect({
      tarballs,
      checkedOut: checkoutsWrite.mock.calls,
      packed: packages.mock.calls,
    }).toEqual({
      tarballs: {
        checkouts: ["/work/baseline"],
        tarballs: {
          outcome: "ok",
          value: {
            baseline: "/work/baseline/b.tgz",
            head: "/work/hone/h.tgz",
          },
        },
      },
      checkedOut: [[{ revision: "v2.0.0-pre.4", directory: "/work/baseline" }]],
      packed: [[{ honeRoot: "/work/baseline" }], [{ honeRoot: "/work/hone" }]],
    });
  });

  it("gives the baseline's tarball to both sides, and packs nothing else, when calibrating", () => {
    const baselineTarball = createAbsoluteRoot("/work/baseline/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const packages = vi
      .fn<HonePackagePort["write"]>()
      .mockReturnValue({ outcome: "ok", value: baselineTarball.value });

    const tarballs = writeTarballs({
      ports: {
        checkouts: {
          read: vi
            .fn<BaselineCheckoutPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baselineRoot.value }),
          write: vi
            .fn<BaselineCheckoutPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        dependencies: {
          write: vi
            .fn<HoneDependenciesPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        packages: { write: packages },
      },
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot.value,
      mode: "calibrate",
    });

    expect({ tarballs, packed: packages.mock.calls }).toEqual({
      tarballs: {
        checkouts: ["/work/baseline"],
        tarballs: {
          outcome: "ok",
          value: {
            baseline: "/work/baseline/b.tgz",
            head: "/work/baseline/b.tgz",
          },
        },
      },
      packed: [[{ honeRoot: "/work/baseline" }]],
    });
  });

  it("claims no checkout to remove, and packs nothing, when the baseline cannot be checked out", () => {
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const packages = vi.fn<HonePackagePort["write"]>();

    const tarballs = writeTarballs({
      ports: {
        checkouts: {
          read: vi
            .fn<BaselineCheckoutPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baselineRoot.value }),
          write: vi.fn<BaselineCheckoutPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "baseline-unchecked-out",
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          }),
        },
        dependencies: { write: vi.fn<HoneDependenciesPort["write"]>() },
        packages: { write: packages },
      },
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot.value,
      mode: "compare",
    });

    expect({ tarballs, packed: packages.mock.calls }).toEqual({
      tarballs: {
        checkouts: [],
        tarballs: {
          outcome: "failed",
          error: {
            side: "baseline",
            failure: {
              kind: "baseline-unchecked-out",
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          },
        },
      },
      packed: [],
    });
  });

  it("keeps a made checkout to remove when the baseline's dependencies cannot be installed", () => {
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const tarballs = writeTarballs({
      ports: {
        checkouts: {
          read: vi
            .fn<BaselineCheckoutPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: baselineRoot.value }),
          write: vi
            .fn<BaselineCheckoutPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        dependencies: {
          write: vi.fn<HoneDependenciesPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "hone-dependencies-uninstalled",
              command: { kind: "exited", status: 1, output: "offline" },
            },
          }),
        },
        packages: { write: vi.fn<HonePackagePort["write"]>() },
      },
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot.value,
      mode: "compare",
    });

    expect(tarballs).toEqual({
      checkouts: ["/work/baseline"],
      tarballs: {
        outcome: "failed",
        error: {
          side: "baseline",
          failure: {
            kind: "hone-dependencies-uninstalled",
            command: { kind: "exited", status: 1, output: "offline" },
          },
        },
      },
    });
  });
});
