import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { ShownPathOfRepository } from "../application/ports/installation/shown-path-of.ts";
import type { ExceptionEntryParser } from "../application/ports/records/exception-entries.ts";
import type { ExceptionRepositoryOf } from "../application/ports/records/exception-repository.ts";
import type { SelectionRepositoryOf } from "../application/ports/selection/selection-repository.ts";
import type { VersionOneCommandRequest } from "../application/ports/version-one-command-request.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createCommit } from "../domain/repository/commit.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import type {
  HelpTopic,
  Subcommand,
} from "../infrastructure/command-line/arguments/command-line.ts";
import { runHelpText } from "../infrastructure/command-line/arguments/run-help.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { type CommandHandler, type Subcommands, createToolCommand } from "./composed-command.ts";
import { INSTALLED_PORTS, createToolSubcommands } from "./run-tool-command.ts";
import type { ToolPorts } from "./tool-ports.ts";

const dispatchedOver = (request: {
  readonly subcommands: Subcommands;
  readonly command: VersionOneCommandRequest;
}): Promise<void> => {
  const command = createToolCommand({
    subcommands: request.subcommands,
    ports: request.command,
    remedyInvocation: "installed-hone",
  });
  return command(request.command);
};

const runSubcommand = (request: {
  readonly installed: ToolPorts;
  readonly subcommand: Subcommand;
  readonly command: VersionOneCommandRequest;
}): Promise<void> =>
  createToolSubcommands({ ...request.installed, ...request.command })[request.subcommand]({
    ...request.command,
    remedyInvocation: "installed-hone",
  });

const ENTRY_URL = "file:///install/src/hone.ts";

const createCommandRequest = (request: {
  readonly process: ProcessPort;
  readonly fileText: FileTextPort;
}): VersionOneCommandRequest => ({
  process: request.process,
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: request.fileText,
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  git: {
    trackedEntries: vi.fn<GitPort["trackedEntries"]>(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
    changedSince: vi.fn<GitPort["changedSince"]>(),
    textInBase: vi.fn<GitPort["textInBase"]>(),
    renamedSince: vi.fn<GitPort["renamedSince"]>(),
  },
  exceptionRepositoryOf: vi.fn<ExceptionRepositoryOf>(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn<ExceptionEntryParser["parseExceptionEntries"]>(),
    importedEntriesIn: vi.fn<ExceptionEntryParser["importedEntriesIn"]>(),
    importSourcesOf: vi.fn<ExceptionEntryParser["importSourcesOf"]>(),
  },
  selectionRepositoryOf: vi.fn<SelectionRepositoryOf>(),
  shownPathOfRepository: vi.fn<ShownPathOfRepository>(),
  moduleUrl: ENTRY_URL,
});

const AUTHORISE_ARGUMENTS: readonly string[] = [
  "--repo",
  "/repo",
  "--answers",
  "claimed-type",
  "--file",
  "src/a.ts",
  "--case",
  "gives-a-value-its-type",
  "--owes",
  "declared-not-asserted",
  "--why",
  "Why does the audit refuse tracker ids in carve-out names?",
  "--because",
  "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
  "--evidence",
  "tools/audit/name-matcher.ts:14",
  "--why",
  "Why does the name matcher accept only lowercase slugs?",
  "--because",
  "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
  "--evidence",
  "tools/git/branch-name.ts:8",
  "--why",
  "Why was the matcher copied from the branch-name validator?",
  "--because",
  "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
  "--evidence",
  "PR #212, merged 2026-07-02",
  "--why",
  "Why did no shared slug type exist when the audit landed?",
  "--because",
  "The values package that now holds RepoPath was split out two months after the audit.",
  "--evidence",
  "packages/values/package.json:3",
  "--why",
  "Why was the values package split out after the audit?",
  "--because",
  "The split waited on the monorepo move, which left older tools on their own patterns.",
  "--evidence",
  "docs/decisions/0007-monorepo.md:21",
  "--root-cause",
  "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  "--root-evidence",
  "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  "--readback",
  "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  "--owner",
  "capture 01a0b421",
];

const UNUSED_PATH: PathPort = {
  join: vi.fn<PathPort["join"]>(),
  relative: vi.fn<PathPort["relative"]>(),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  directoryOf: vi.fn<PathPort["directoryOf"]>(),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
};

const UNUSED_FILE_TEXT: FileTextPort = {
  read: vi.fn<FileTextPort["read"]>(),
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>(),
};

const UNUSED_MODULES: ModuleLoaderPort = { load: vi.fn<ModuleLoaderPort["load"]>() };

const UNUSED_GIT: GitPort = {
  trackedEntries: vi.fn<GitPort["trackedEntries"]>(),
  entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
};

const processWith = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const commandRequest = (request: { readonly process: ProcessPort }): VersionOneCommandRequest => ({
  process: request.process,
  path: UNUSED_PATH,
  fileText: UNUSED_FILE_TEXT,
  modules: UNUSED_MODULES,
  git: UNUSED_GIT,
  exceptionRepositoryOf: vi.fn<ExceptionRepositoryOf>(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn<ExceptionEntryParser["parseExceptionEntries"]>(),
    importedEntriesIn: vi.fn<ExceptionEntryParser["importedEntriesIn"]>(),
    importSourcesOf: vi.fn<ExceptionEntryParser["importSourcesOf"]>(),
  },
  selectionRepositoryOf: vi.fn<SelectionRepositoryOf>(),
  shownPathOfRepository: vi.fn<ShownPathOfRepository>(),
  moduleUrl: ENTRY_URL,
});

const createSpiedSubcommands = (): Subcommands => ({
  check: vi.fn<CommandHandler>().mockResolvedValue(undefined),
  project: vi.fn<CommandHandler>().mockResolvedValue(undefined),
  "record-debt": vi.fn<CommandHandler>().mockResolvedValue(undefined),
  "prune-debt": vi.fn<CommandHandler>().mockResolvedValue(undefined),
  authorise: vi.fn<CommandHandler>().mockResolvedValue(undefined),
  explain: vi.fn<CommandHandler>().mockResolvedValue(undefined),
  "split-records": vi.fn<CommandHandler>().mockResolvedValue(undefined),
  upgrade: vi.fn<CommandHandler>().mockResolvedValue(undefined),
});

const outputOf = (request: { readonly process: ProcessPort }) => ({
  writes: vi.mocked(request.process.writeOut).mock.calls,
  exits: vi.mocked(request.process.exitWith).mock.calls,
});

describe("createToolCommand", () => {
  it("runs the check subcommand with the same ports and the arguments after it", async () => {
    const subcommands = createSpiedSubcommands();
    const request = commandRequest({
      process: processWith({ arguments: ["check", "--repo", "/repo"] }),
    });

    await dispatchedOver({ subcommands, command: request });
    const calls = vi.mocked(subcommands.check).mock.calls;

    expect(calls).toEqual([
      [
        {
          ...request,
          remedyInvocation: "installed-hone",
          process: { ...request.process, arguments: ["--repo", "/repo"] },
        },
      ],
    ]);
    expect(subcommands.project).not.toHaveBeenCalled();
    expect(subcommands["record-debt"]).not.toHaveBeenCalled();
    expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
  });

  it("runs the explain subcommand with the same ports and the arguments after it", async () => {
    const subcommands = createSpiedSubcommands();
    const request = commandRequest({
      process: processWith({
        arguments: ["explain", "--repo", "/repo", "--name", "date-used-directly", "--json"],
      }),
    });

    await dispatchedOver({ subcommands, command: request });

    const calls = vi.mocked(subcommands.explain).mock.calls;

    expect(calls).toEqual([
      [
        {
          ...request,
          remedyInvocation: "installed-hone",
          process: {
            ...request.process,
            arguments: ["--repo", "/repo", "--name", "date-used-directly", "--json"],
          },
        },
      ],
    ]);
    expect(subcommands.check).not.toHaveBeenCalled();
  });

  it("runs the project subcommand with the same ports and the arguments after it", async () => {
    const subcommands = createSpiedSubcommands();
    const request = commandRequest({
      process: processWith({ arguments: ["project", "--repo", "/repo"] }),
    });

    await dispatchedOver({ subcommands, command: request });
    const calls = vi.mocked(subcommands.project).mock.calls;

    expect(subcommands.check).not.toHaveBeenCalled();
    expect(calls).toEqual([
      [
        {
          ...request,
          remedyInvocation: "installed-hone",
          process: { ...request.process, arguments: ["--repo", "/repo"] },
        },
      ],
    ]);
    expect(subcommands["record-debt"]).not.toHaveBeenCalled();
    expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
  });

  it("runs the record-debt subcommand with the same ports and the arguments after it", async () => {
    const subcommands = createSpiedSubcommands();
    const request = commandRequest({
      process: processWith({
        arguments: ["record-debt", "--repo", "/repo", "--base-revision", "HEAD"],
      }),
    });

    await dispatchedOver({ subcommands, command: request });
    const calls = vi.mocked(subcommands["record-debt"]).mock.calls;

    expect(subcommands.check).not.toHaveBeenCalled();
    expect(subcommands.project).not.toHaveBeenCalled();
    expect(calls).toEqual([
      [
        {
          ...request,
          remedyInvocation: "installed-hone",
          process: {
            ...request.process,
            arguments: ["--repo", "/repo", "--base-revision", "HEAD"],
          },
        },
      ],
    ]);
    expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
  });

  it("runs the prune-debt subcommand with the same ports and the arguments after it", async () => {
    const subcommands = createSpiedSubcommands();
    const request = commandRequest({
      process: processWith({
        arguments: ["prune-debt", "--repo", "/repo", "--base-revision", "origin/main"],
      }),
    });

    await dispatchedOver({ subcommands, command: request });
    const calls = vi.mocked(subcommands["prune-debt"]).mock.calls;

    expect(subcommands.check).not.toHaveBeenCalled();
    expect(subcommands.project).not.toHaveBeenCalled();
    expect(subcommands["record-debt"]).not.toHaveBeenCalled();
    expect(calls).toEqual([
      [
        {
          ...request,
          remedyInvocation: "installed-hone",
          process: {
            ...request.process,
            arguments: ["--repo", "/repo", "--base-revision", "origin/main"],
          },
        },
      ],
    ]);
  });
});

describe("createToolCommand refusing an invocation it cannot read", () => {
  it.each([
    {
      given: [],
      line: "load failure: arguments-invalid hone needs a command, check, project, record-debt, prune-debt, authorise, explain, split-records or upgrade; run hone --help for usage\n",
    },
    {
      given: ["lint", "--repo", "/repo"],
      line: 'load failure: arguments-invalid hone has no command "lint"; its commands are check, project, record-debt, prune-debt, authorise, explain, split-records and upgrade; run hone --help for usage\n',
    },
  ])(
    "exits 2 with the arguments-invalid line and runs nothing, given $given",
    async ({ given, line }) => {
      const subcommands = createSpiedSubcommands();
      const processPort = processWith({ arguments: given });

      await dispatchedOver({ subcommands, command: commandRequest({ process: processPort }) });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [[{ text: line }]],
        exits: [[{ code: 2 }]],
      });
      expect(subcommands.check).not.toHaveBeenCalled();
      expect(subcommands.project).not.toHaveBeenCalled();
      expect(subcommands["record-debt"]).not.toHaveBeenCalled();
      expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
    },
  );
});

const helpRequest = (request: {
  readonly process: ProcessPort;
  readonly exists: FileTextPort["exists"];
}): VersionOneCommandRequest => ({
  ...commandRequest({ process: request.process }),
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: { ...UNUSED_FILE_TEXT, exists: request.exists },
});

describe("createToolCommand printing help", () => {
  it.each([
    { given: ["--help"], topic: "tool" },
    { given: ["check", "--repo", "/repo", "--help"], topic: "check" },
    { given: ["project", "-h"], topic: "project" },
    { given: ["upgrade", "--help"], topic: "upgrade" },
  ] as const)(
    "prints version 2's $topic help for a version 2 repository, and for no repository, and exits 0, running nothing, given $given",
    async ({ given, topic }) => {
      const subcommands = createSpiedSubcommands();
      const processPort = processWith({ arguments: given });

      await dispatchedOver({
        subcommands,
        command: helpRequest({
          process: processPort,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("absent")
            .mockReturnValue("present"),
        }),
      });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [[{ text: runHelpText({ topic }) }]],
        exits: [[{ code: 0 }]],
      });
      expect(subcommands.check).not.toHaveBeenCalled();
      expect(subcommands.project).not.toHaveBeenCalled();
      expect(subcommands["record-debt"]).not.toHaveBeenCalled();
      expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
    },
  );

  it.each([
    { given: ["--help"], topic: "tool" },
    { given: ["check", "--repo", "/repo", "--help"], topic: "check" },
    { given: ["project", "--repo", "/repo", "--help"], topic: "project" },
    { given: ["record-debt", "--repo", "/repo", "-h"], topic: "record-debt" },
    { given: ["prune-debt", "--repo", "/repo", "--help"], topic: "prune-debt" },
    { given: ["authorise", "--repo", "/repo", "--help"], topic: "authorise" },
    { given: ["upgrade", "--repo", "/repo", "--help"], topic: "upgrade" },
    { given: ["split-records", "--repo", "/repo", "--help"], topic: "split-records" },
  ] satisfies readonly { readonly given: readonly string[]; readonly topic: HelpTopic }[])(
    "prints current $topic help for a repository holding disciplines.json without running a command, given $given",
    async ({ given, topic }) => {
      const subcommands = createSpiedSubcommands();
      const processPort = processWith({ arguments: given });

      await dispatchedOver({
        subcommands,
        command: helpRequest({
          process: processPort,
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        }),
      });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [[{ text: runHelpText({ topic }) }]],
        exits: [[{ code: 0 }]],
      });
      expect(subcommands.check).not.toHaveBeenCalled();
      expect(subcommands.project).not.toHaveBeenCalled();
      expect(subcommands["record-debt"]).not.toHaveBeenCalled();
      expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
    },
  );

  it("prints version 2's help for a repository holding neither settings file", async () => {
    const processPort = processWith({ arguments: ["check", "--repo", "/repo", "--help"] });

    await dispatchedOver({
      subcommands: createSpiedSubcommands(),
      command: helpRequest({
        process: processPort,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      }),
    });

    const output = outputOf({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: runHelpText({ topic: "check" }) }]],
      exits: [[{ code: 0 }]],
    });
  });

  it("prints migration help for split-records for a version 2 repository", async () => {
    const processPort = processWith({ arguments: ["split-records", "--repo", "/repo", "--help"] });

    await dispatchedOver({
      subcommands: createSpiedSubcommands(),
      command: helpRequest({
        process: processPort,
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValue("present"),
      }),
    });

    const output = outputOf({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: runHelpText({ topic: "split-records" }) }]],
      exits: [[{ code: 0 }]],
    });
  });
});

const versionRequest = (request: {
  readonly process: ProcessPort;
  readonly read: ReturnType<FileTextPort["read"]>;
}): VersionOneCommandRequest => ({
  ...commandRequest(request),
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: {
    ...UNUSED_FILE_TEXT,
    read: vi.fn<FileTextPort["read"]>().mockReturnValue(request.read),
  },
});

describe("createToolCommand printing the version", () => {
  it("prints the installed version and exits 0, running nothing", async () => {
    const subcommands = createSpiedSubcommands();
    const processPort = processWith({ arguments: ["--version"] });

    await dispatchedOver({
      subcommands,
      command: versionRequest({
        process: processPort,
        read: { outcome: "ok", value: '{ "version": "1.2.3" }' },
      }),
    });

    const output = outputOf({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: "1.2.3\n" }]],
      exits: [[{ code: 0 }]],
    });
    expect(subcommands.check).not.toHaveBeenCalled();
    expect(subcommands.project).not.toHaveBeenCalled();
    expect(subcommands["record-debt"]).not.toHaveBeenCalled();
    expect(subcommands["prune-debt"]).not.toHaveBeenCalled();
  });

  it("exits 2 with the load failure line when the install's package.json cannot be read", async () => {
    const processPort = processWith({ arguments: ["--version"] });

    await dispatchedOver({
      subcommands: createSpiedSubcommands(),
      command: versionRequest({
        process: processPort,
        read: {
          outcome: "failed",
          error: { kind: "unreadable", path: "/install/package.json", detail: "EACCES" },
        },
      }),
    });

    const output = outputOf({ process: processPort });

    expect(output).toEqual({
      writes: [[{ text: "load failure: file-unreadable /install/package.json EACCES\n" }]],
      exits: [[{ code: 2 }]],
    });
  });
});

const rejecting: CommandHandler = () =>
  Promise.reject(new Error("Cannot read properties of undefined"));

const throwing: CommandHandler = () => Promise.resolve(BigInt("one")).then(() => undefined);

describe("createToolCommand when a command fails unexpectedly", () => {
  it.each([
    {
      handler: rejecting,
      line: "load failure: unexpected-error Cannot read properties of undefined\n",
    },
    { handler: throwing, line: "load failure: unexpected-error Cannot convert one to a BigInt\n" },
  ])(
    "exits 2 with an unexpected-error load failure line, so exit 1 always means a failing verdict: $line",
    async ({ handler, line }) => {
      const processPort = processWith({ arguments: ["check", "--repo", "/repo"] });

      await dispatchedOver({
        subcommands: {
          check: handler,
          project: handler,
          "record-debt": handler,
          "prune-debt": handler,
          authorise: handler,
          explain: handler,
          "split-records": handler,
          upgrade: handler,
        },
        command: commandRequest({ process: processPort }),
      });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [[{ text: line }]],
        exits: [[{ code: 2 }]],
      });
    },
  );
});

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const UNRESOLVABLE_PATH: PathPort = {
  ...POSIX_PATH,
  resolve: ({ path }) => ({
    outcome: "failed",
    error: { kind: "working-directory-unusable", path },
  }),
};

describe("TOOL_SUBCOMMANDS authorise, which has no version 1 form", () => {
  it.each([
    {
      case: "a repository holding disciplines.json",
      disciplines: "present",
      config: "absent",
      path: POSIX_PATH,
      arguments: ["--repo", "/repo"],
      line: "load failure: upgrade-needed disciplines.json: this is a version 1 file; run npm exec --no -- hone upgrade --repo ../repo, which rewrites every version 1 file for this version, and commit what it writes\n",
    },
    {
      case: "a folder holding neither settings file",
      disciplines: "absent",
      config: "absent",
      path: POSIX_PATH,
      arguments: ["--repo", "/repo"],
      line: "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    },
    {
      case: "no --repo, run from a folder without hone.config.json",
      disciplines: "absent",
      config: "absent",
      path: POSIX_PATH,
      arguments: [],
      line: "load failure: config-absent /work holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    },
    {
      case: "a --repo that resolves to no absolute path",
      disciplines: "absent",
      config: "absent",
      path: UNRESOLVABLE_PATH,
      arguments: ["--repo", "src"],
      line: "load failure: arguments-invalid --repo src resolves to no absolute path\n",
    },
  ] as const)(
    "prints one load failure line naming what is wrong, and exits 2, given $case",
    async ({ disciplines, config, path, arguments: given, line }) => {
      assert(INSTALLED_PORTS.outcome === "ok");
      const processPort = processWith({ arguments: given });

      await runSubcommand({
        installed: INSTALLED_PORTS.value,
        subcommand: "authorise",
        command: {
          ...createCommandRequest({
            process: processPort,
            fileText: {
              ...UNUSED_FILE_TEXT,
              exists: vi
                .fn<FileTextPort["exists"]>()
                .mockReturnValueOnce(disciplines)
                .mockReturnValueOnce(config)
                .mockReturnValueOnce(disciplines)
                .mockReturnValue(config),
              read: vi.fn<FileTextPort["read"]>().mockReturnValue({
                outcome: "failed",
                error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
              }),
            },
          }),
          path,
        },
      });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [[{ text: line }]],
        exits: [[{ code: 2 }]],
      });
    },
  );
});

function createRecordKindsDirectory(): DirectoryPort {
  return {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [{ name: "record-kinds", kind: "directory" }],
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "authorised-location.json", kind: "file" },
          { name: "authorised-location.md", kind: "file" },
          { name: "debt.json", kind: "file" },
          { name: "debt.md", kind: "file" },
        ],
      }),
    create: vi.fn<DirectoryPort["create"]>(),
  };
}

describe("TOOL_SUBCOMMANDS on a folder holding neither settings file", () => {
  it.each([
    { subcommand: "check", given: ["--repo", "/repo"] },
    { subcommand: "project", given: ["--repo", "/repo"] },
    { subcommand: "record-debt", given: ["--repo", "/repo", "--base-revision", "main"] },
    { subcommand: "prune-debt", given: ["--repo", "/repo", "--base-revision", "main"] },
    { subcommand: "upgrade", given: ["--repo", "/repo"] },
    { subcommand: "split-records", given: ["--repo", "/repo"] },
    { subcommand: "authorise", given: AUTHORISE_ARGUMENTS },
    { subcommand: "explain", given: ["--repo", "/repo", "--name", "date-used-directly"] },
  ] as const)(
    "prints the config-absent line and exits 2, given $subcommand",
    async ({ subcommand, given }) => {
      assert(INSTALLED_PORTS.outcome === "ok");
      const processPort = processWith({ arguments: given });
      const command = createCommandRequest({
        process: processPort,
        fileText: {
          ...UNUSED_FILE_TEXT,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("present")
            .mockReturnValueOnce("present")
            .mockReturnValue("absent"),
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({
              outcome: "ok",
              value: '{ "version": 1, "clauses": [], "recordKinds": {} }',
            })
            .mockReturnValueOnce({
              outcome: "ok",
              value: "# Authorised location\n",
            })
            .mockReturnValueOnce({
              outcome: "ok",
              value: '{ "phrase": "an authorised location" }\n',
            })
            .mockReturnValueOnce({ outcome: "ok", value: "# Debt\n" })
            .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "debt" }\n' })
            .mockReturnValue({
              outcome: "failed",
              error: { kind: "unreadable", path: "/install/package.json", detail: "ENOENT" },
            }),
        },
      });
      const directory = createRecordKindsDirectory();

      await runSubcommand({
        installed: { ...INSTALLED_PORTS.value, directory },
        subcommand,
        command,
      });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [
          [
            {
              text: "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
            },
          ],
        ],
        exits: [[{ code: 2 }]],
      });
    },
  );
});

describe("TOOL_SUBCOMMANDS on a repository holding hone.config.json", () => {
  it("says there is nothing to upgrade and writes nothing when asked to upgrade", async () => {
    assert(INSTALLED_PORTS.outcome === "ok");
    const processPort = processWith({ arguments: ["--repo", "/repo"] });
    const write = vi.fn<FileTextPort["write"]>();

    await runSubcommand({
      installed: INSTALLED_PORTS.value,
      subcommand: "upgrade",
      command: createCommandRequest({
        process: processPort,
        fileText: {
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("absent")
            .mockReturnValue("present"),
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: '{ "version": 2, "ruleSets": {}, "checks": {} }',
          }),
          write,
        },
      }),
    });
    const output = outputOf({ process: processPort });

    expect([output, write.mock.calls]).toEqual([
      {
        writes: [
          [
            {
              text: "nothing to upgrade: the settings and rule sets already hold this version's format\n",
            },
          ],
        ],
        exits: [[{ code: 0 }]],
      },
      [],
    ]);
  });

  it.each(["split-records"] as const)(
    "prints one not-ready-yet line naming %s and exits 2",
    async (subcommand) => {
      assert(INSTALLED_PORTS.outcome === "ok");
      const processPort = processWith({ arguments: ["--repo", "/repo"] });
      const request = {
        ...commandRequest({ process: processPort }),
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          ...UNUSED_FILE_TEXT,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("present"),
        },
      };

      await runSubcommand({ installed: INSTALLED_PORTS.value, subcommand, command: request });

      const output = outputOf({ process: processPort });

      expect(output).toEqual({
        writes: [
          [
            {
              text: `load failure: not-ready-yet split-records: this release runs split-records on version 1 files only, and this repository holds hone.config.json
`,
            },
          ],
        ],
        exits: [[{ code: 2 }]],
      });
    },
  );
});

describe("INSTALLED_PORTS", () => {
  it("holds the records folder and version 1 paths the tool is installed with, each by its own name", () => {
    assert(INSTALLED_PORTS.outcome === "ok");

    const { recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder } =
      INSTALLED_PORTS.value;

    expect({ recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder }).toEqual({
      recordsFolder: "hone-records",
      versionOneSettingsFile: "disciplines.json",
      exceptionsFile: "discipline-exceptions.json",
      exceptionsFolder: "discipline-exceptions",
    });
  });

  it("reads whether the base holds hone.config.json through the stages it binds", () => {
    assert(INSTALLED_PORTS.outcome === "ok");
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });
    const git = { ...INSTALLED_PORTS.value.git, textInBase };
    const stages = INSTALLED_PORTS.value.stagesOver({
      ports: { ...INSTALLED_PORTS.value, git },
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
    });
    const reads = stages.reads({
      base: { measured: "yes", commit: commit.value, provenance: "in-history" },
    });

    const comparability = reads.comparability();

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "hone.config.json",
          },
        ],
      ],
    });
  });
});
