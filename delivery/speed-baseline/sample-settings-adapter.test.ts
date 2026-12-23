import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createSampleSettingsPort } from "./sample-settings-adapter.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

describe("createSampleSettingsPort write", () => {
  it("writes the side's own sample settings as the copy's hone.config.json", () => {
    const sampleSettings = createRepoPath(SAMPLE_SETTINGS);
    assert(sampleSettings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/baseline", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineRoot, installRoot] = roots.value;

    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }\n' });
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const settings = createSampleSettingsPort({
      fileText: { read, write },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const written = settings.write({
      honeRoot: baselineRoot,
      copy: installRoot,
      settings: sampleSettings.value,
    });

    expect({ written, read: read.mock.calls, write: write.mock.calls }).toEqual({
      written: { outcome: "ok", value: null },
      read: [[{ path: "/work/baseline/delivery/speed-baseline/oxlint-sample-settings.json" }]],
      write: [[{ path: "/work/install/hone.config.json", text: '{ "version": 2 }\n' }]],
    });
  });

  it("writes nothing, and names the file, when the side holds no sample settings", () => {
    const sampleSettings = createRepoPath(SAMPLE_SETTINGS);
    assert(sampleSettings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/baseline", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineRoot, installRoot] = roots.value;

    const write = vi.fn<FileTextPort["write"]>();
    const settings = createSampleSettingsPort({
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/work/baseline/delivery/speed-baseline/oxlint-sample-settings.json",
            detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
          },
        }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const written = settings.write({
      honeRoot: baselineRoot,
      copy: installRoot,
      settings: sampleSettings.value,
    });

    expect({ written, writes: write.mock.calls }).toEqual({
      written: {
        outcome: "failed",
        error: {
          kind: "sample-settings-unread",
          path: "/work/baseline/delivery/speed-baseline/oxlint-sample-settings.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      },
      writes: [],
    });
  });

  it("names the copy's settings file when it cannot be written", () => {
    const sampleSettings = createRepoPath(SAMPLE_SETTINGS);
    assert(sampleSettings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/hone", "/work/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, installRoot] = roots.value;

    const settings = createSampleSettingsPort({
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unwritable",
            path: "/work/install/hone.config.json",
            detail: { kind: "parser-text", parser: "node", text: "EACCES" },
          },
        }),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const written = settings.write({
      honeRoot: honeRoot,
      copy: installRoot,
      settings: sampleSettings.value,
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "sample-settings-unwritten",
        path: "/work/install/hone.config.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});
