import { assert, describe, expect, it, vi } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { packagePlanOf } from "./package-plan.ts";
import {
  createSourceFilePath,
  readPackagePlan,
  type ShippedSourcesPorts,
} from "./shipped-sources.ts";

describe("createSourceFilePath", () => {
  it("names a repository path's file under the package root", () => {
    const path = createSourceFilePath({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        packageRoot: "/pkg",
      },
      path: "src/infrastructure/x.ts",
    });

    expect(path).toBe("/pkg/src/infrastructure/x.ts");
  });
});

describe("readPackagePlan", () => {
  it("plans from the root files present and each shipped source folder's files, in that order, leaving out folders", () => {
    const expected = packagePlanOf({
      sourcePaths: ["README.md", "LICENSE", "src/hone.ts", "docs/why-chain-contract.md"],
      pieces: [],
    });
    assert(expected.outcome === "ok");
    const listSourceFolder = vi
      .fn<ShippedSourcesPorts["listSourceFolder"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { path: "hone.ts", name: "hone.ts", entryKind: "file" },
          { path: "domain", name: "domain", entryKind: "folder" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { path: "why-chain-contract.md", name: "why-chain-contract.md", entryKind: "file" },
          { path: "extending.md", name: "extending.md", entryKind: "folder" },
        ],
      });
    const findRootFile = vi
      .fn<ShippedSourcesPorts["findRootFile"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");

    const plan = readPackagePlan({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        listSourceFolder,
        findRootFile,
        readPiece: vi.fn<ShippedSourcesPorts["readPiece"]>(),
        packageRoot: "/pkg",
      },
    });

    expect({
      plan,
      listed: listSourceFolder.mock.calls,
      found: findRootFile.mock.calls,
    }).toEqual({
      plan: expected,
      found: [
        [{ path: "/pkg/README.md" }],
        [{ path: "/pkg/ADOPTING.md" }],
        [{ path: "/pkg/MIGRATING.md" }],
        [{ path: "/pkg/CHANGELOG.md" }],
        [{ path: "/pkg/LICENSE" }],
      ],
      listed: [
        [{ path: "/pkg/src" }],
        [{ path: "/pkg/rules" }],
        [{ path: "/pkg/methods" }],
        [{ path: "/pkg/docs" }],
      ],
    });
  });

  it("fails naming the source folder it could not list", () => {
    const listSourceFolder = vi
      .fn<ShippedSourcesPorts["listSourceFolder"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "parser-text", parser: "node", text: "EACCES" },
      })
      .mockReturnValue({ outcome: "ok", value: [] });

    const plan = readPackagePlan({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        listSourceFolder,
        findRootFile: () => "absent",
        readPiece: vi.fn<ShippedSourcesPorts["readPiece"]>(),
        packageRoot: "/pkg",
      },
    });

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "file-step-failed",
        step: "list",
        path: "rules",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });

  it("fails naming the shipped piece it could not read", () => {
    const readPiece = vi.fn<ShippedSourcesPorts["readPiece"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/pkg/src/infrastructure/engines/walker/CD-15/piece.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const plan = readPackagePlan({
      context: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        listSourceFolder: vi
          .fn<ShippedSourcesPorts["listSourceFolder"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [
              {
                path: "infrastructure/engines/walker/CD-15/piece.json",
                name: "piece.json",
                entryKind: "file",
              },
            ],
          })
          .mockReturnValue({ outcome: "ok", value: [] }),
        findRootFile: () => "absent",
        readPiece,
        packageRoot: "/pkg",
      },
    });

    expect({ plan, read: readPiece.mock.calls }).toEqual({
      plan: {
        outcome: "failed",
        error: {
          kind: "file-step-failed",
          step: "read",
          path: "/pkg/src/infrastructure/engines/walker/CD-15/piece.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
      read: [[{ path: "/pkg/src/infrastructure/engines/walker/CD-15/piece.json" }]],
    });
  });
});
