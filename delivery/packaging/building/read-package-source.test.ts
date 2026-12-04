import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { readPackageSource } from "./read-package-source.ts";

describe("readPackageSource", () => {
  it("plans the listed source and reads the manifest, the lock and each copied file", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "{}" })
      .mockReturnValueOnce({ outcome: "ok", value: "lockfileVersion: '9.0'\n" })
      .mockReturnValueOnce({ outcome: "ok", value: "# Hone\n" });

    const source = readPackageSource({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("present")
            .mockReturnValue("absent"),
        },
        scratch: {
          listTree: vi
            .fn<ScratchFilesPort["listTree"]>()
            .mockReturnValueOnce({
              outcome: "ok",
              value: [{ path: "hone.ts", name: "hone.ts", entryKind: "file" }],
            })
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
      },
      packageRoot: "/package",
    });

    expect({ source, read: read.mock.calls }).toEqual({
      source: {
        outcome: "ok",
        value: {
          plan: {
            entryPoints: [
              "src/hone.ts",
              "src/eslint-plugin.ts",
              "src/rule-set.ts",
              "src/testing.ts",
              "src/walker.ts",
            ],
            command: "src/hone.js",
            copied: ["README.md"],
            pieces: [],
            exported: [],
          },
          developmentManifest: "{}",
          lock: { path: "/package/pnpm-lock.yaml", text: "lockfileVersion: '9.0'\n" },
          copied: [{ path: "README.md", text: "# Hone\n" }],
        },
      },
      read: [
        [{ path: "/package/package.json" }],
        [{ path: "/package/pnpm-lock.yaml" }],
        [{ path: "/package/README.md" }],
      ],
    });
  });

  it("fails naming a shipped piece.json the plan cannot read", () => {
    const source = readPackageSource({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "{ clauses" }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        },
        scratch: {
          listTree: vi
            .fn<ScratchFilesPort["listTree"]>()
            .mockReturnValueOnce({
              outcome: "ok",
              value: [
                {
                  path: "infrastructure/engines/typescript-compiler/CD-15/piece.json",
                  name: "piece.json",
                  entryKind: "file",
                },
              ],
            })
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
      },
      packageRoot: "/package",
    });

    expect(source).toEqual({
      outcome: "failed",
      error: expect.stringMatching(
        /^FAIL: plan src\/infrastructure\/engines\/typescript-compiler\/CD-15\/piece\.json: /,
      ),
    });
  });

  it("fails naming a source file it cannot read", () => {
    const source = readPackageSource({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/package/package.json", detail: "ENOENT" },
          }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        },
        scratch: {
          listTree: vi
            .fn<ScratchFilesPort["listTree"]>()
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
      },
      packageRoot: "/package",
    });

    expect(source).toEqual({
      outcome: "failed",
      error: "FAIL: read /package/package.json: ENOENT",
    });
  });

  it("fails naming a source folder it cannot list", () => {
    const source = readPackageSource({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        },
        scratch: {
          listTree: vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "effect-failed", detail: "EACCES" },
          }),
        },
      },
      packageRoot: "/package",
    });

    expect(source).toEqual({ outcome: "failed", error: "FAIL: list src: EACCES" });
  });
});
