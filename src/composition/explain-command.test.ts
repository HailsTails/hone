import { describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import { createSettingsSourcesFactory } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort, createPathPort } from "../infrastructure/node/path-port.ts";
import { readVersionOneAdditions } from "../infrastructure/upgrade/version-one-clauses/version-one-additions.ts";
import { createCommandHandler } from "./composed-command.ts";
import { EXPLAIN } from "./explain-command.ts";

const ENTRY_URL = new URL("../hone.ts", import.meta.url).href;

const REPOSITORY_PORTS = {
  fileText: createDefaultFileTextPort({}),
  path: createDefaultPathPort({}),
  directory: createDefaultDirectoryPort({}),
  settingsSourcesOf: createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions }),
};

const createProcess = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

describe("EXPLAIN over this repository", () => {
  it("prints one line for each link of a rule's chain, the rule first with its own page, and exits 0", async () => {
    const process = createProcess({ arguments: ["--repo", ".", "--name", "doer-or-orchestrator"] });
    const explain = createCommandHandler({ tool: EXPLAIN, ports: REPOSITORY_PORTS });

    await explain({ process, moduleUrl: ENTRY_URL, remedyInvocation: "installed-hone" });

    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^rule doer-or-orchestrator rules\/rules\/doer-or-orchestrator\.md /,
            ),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("prints the chain of a check address as JSON with --json, and exits 0", async () => {
    const process = createProcess({
      arguments: ["--repo", ".", "--name", "ambient-randomness#random-call", "--json"],
    });
    const explain = createCommandHandler({ tool: EXPLAIN, ports: REPOSITORY_PORTS });

    await explain({ process, moduleUrl: ENTRY_URL, remedyInvocation: "installed-hone" });

    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^\{\n {2}"name": "ambient-randomness#random-call",\n {2}"chains": \[\n {4}\{\n {6}"kind": "check",[\s\S]*"page": "rules\/typescript\/symptoms\/ambient-randomness\/random-call\.md"[\s\S]*\}\n$/,
            ),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("names the closest held names and exits 1 for a name nothing holds", async () => {
    const process = createProcess({ arguments: ["--repo", ".", "--name", "doer-or-orchestrater"] });
    const explain = createCommandHandler({ tool: EXPLAIN, ports: REPOSITORY_PORTS });

    await explain({ process, moduleUrl: ENTRY_URL, remedyInvocation: "installed-hone" });

    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^[^\n]*\bdoer-or-orchestrater\b[^\n]*\bdoer-or-orchestrator\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });
});

describe("EXPLAIN when the catalogue cannot be read", () => {
  it("prints the load failure naming what it could not read, and exits 2", async () => {
    const process = createProcess({
      arguments: ["--repo", "/work/shop", "--name", "does-one-job"],
    });
    const explain = createCommandHandler({
      tool: EXPLAIN,
      ports: {
        fileText: {
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: "/install/rules", detail: "ENOENT" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        directory: {
          list: vi.fn<DirectoryPort["list"]>(),
          create: vi.fn<DirectoryPort["create"]>(),
        },
        settingsSourcesOf: createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions }),
      },
    });

    await explain({
      process,
      moduleUrl: "file:///install/src/hone.ts",
      remedyInvocation: "installed-hone",
    });

    const output = {
      writes: vi.mocked(process.writeOut).mock.calls,
      exits: vi.mocked(process.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: catalogue-not-read \.\.\/\.\.\/install\/rules: the symptom catalogue is missing from this install; reinstall @hailstails\/hone\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });
});
