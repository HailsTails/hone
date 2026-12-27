import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { mapRootResolutionToToolchainLoad, type ToolchainLoad } from "./toolchain-load.ts";

describe("mapRootResolutionToToolchainLoad", () => {
  it("loads the toolchain from the install root it was handed", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi
      .fn<(installRoot: AbsolutePath) => ToolchainLoad<string>>()
      .mockResolvedValue({ outcome: "ok", value: "toolchain" });

    const toolchain = await mapRootResolutionToToolchainLoad({
      installRoot: { outcome: "ok", value: installRoot.value },
      load,
    });

    expect({ toolchain, loadedFrom: load.mock.calls }).toEqual({
      toolchain: { outcome: "ok", value: "toolchain" },
      loadedFrom: [["/install"]],
    });
  });

  it("is tool-failed naming the entry URL, without loading, when the install root is unresolvable", async () => {
    const load = vi
      .fn<(installRoot: AbsolutePath) => ToolchainLoad<string>>()
      .mockResolvedValue({ outcome: "ok", value: "toolchain" });

    const toolchain = await mapRootResolutionToToolchainLoad({
      installRoot: {
        outcome: "failed",
        error: {
          kind: "install-root-unresolvable",
          url: "https://example.invalid/runner.js",
          cause: { kind: "entry-unresolved", detail: "the text is not a file: URL" },
        },
      },
      load,
    });

    expect({ toolchain, loadedFrom: load.mock.calls }).toEqual({
      toolchain: {
        outcome: "failed",
        error: [
          {
            kind: "tool-failed",
            detail: {
              kind: "install-root-unresolvable",
              url: "https://example.invalid/runner.js",
              cause: { kind: "entry-unresolved", detail: "the text is not a file: URL" },
            },
          },
        ],
      },
      loadedFrom: [],
    });
  });
});
