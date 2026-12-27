import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createDefaultPackageBuilder } from "./default-package-builder.ts";

describe("createDefaultPackageBuilder", () => {
  it("builds from the package root it is given, through the ports it is given", async () => {
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "ok",
      value: [],
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/package/package.json", detail: "EACCES: package.json" },
    });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");
    const builder = createDefaultPackageBuilder({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      fileText: {
        read,
        exists,
        write: vi.fn<FileTextPort["write"]>(),
      },
      scratch: {
        createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
        removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
        makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
        copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
        listTree,
        digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
        realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
      },
    });

    const built = await builder.run({ packageRoot: "/package", outputRoot: "/output" });

    expect({
      built,
      listed: listTree.mock.calls[0],
      found: exists.mock.calls[0],
      read: read.mock.calls,
    }).toEqual({
      built: {
        outcome: "failed",
        error: {
          kind: "file-step-failed",
          step: "read",
          path: "/package/package.json",
          detail: "EACCES: package.json",
        },
      },
      listed: [{ path: "/package/src" }],
      found: [{ path: "/package/README.md" }],
      read: [[{ path: "/package/package.json" }]],
    });
  });
});
