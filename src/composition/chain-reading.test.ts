import { describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import { createSettingsSources } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { readChains } from "./chain-reading.ts";

describe("readChains", () => {
  it("fails as not read, naming the catalogue it could not read, when the install holds nothing", () => {
    const ports = {
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/rules", detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      settingsSourcesOf: createSettingsSources,
    };

    const chains = readChains({
      ports,
      moduleUrl: "file:///install/src/rule-set.ts",
      repo: "/work/shop",
      name: "ambient-randomness",
    });

    expect(chains).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-not-read",
        detail: expect.stringContaining("/install/rules"),
      },
    });
  });
});
