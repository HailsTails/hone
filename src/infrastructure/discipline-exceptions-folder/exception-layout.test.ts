import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { StructuralExceptionEntry } from "../../domain/records/discipline-exceptions/exception-entry.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { createPathPort, type WorkingDirectory } from "../node/path-port.ts";
import { createExceptionRepository, mapEntryToPlacement } from "./exception-layout.ts";

const EXCEPTIONS_FILE = "discipline-exceptions.json";

const EXCEPTIONS_FOLDER = "discipline-exceptions";

const CONFIG_FILE = "config/exceptions.json";

const CONFIG_FOLDER = "config/exceptions";

const CARVE_OUTS_19_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    },
    {
      "kind": "file-carve-out",
      "clause": "hone/CD-19#import-boundaries",
      "file": "src/b.ts",
      "reason": "awaiting the port"
    }
  ]
}
`;

const ADAPTER: StructuralExceptionEntry = {
  kind: "file-carve-out",
  clause: "CD-19#import-boundaries",
  file: "src/a.ts",
  reason: "held by the adapter",
};

const WIRE: StructuralExceptionEntry = {
  kind: "file-carve-out",
  clause: "CD-6#identifier-names",
  file: "src/d.ts",
  reason: "names from the wire format, “quoted” and \\ escaped",
};

const WRAPPING: StructuralExceptionEntry = {
  kind: "authorised-location",
  clause: "CD-19#import-boundaries",
  file: "src/c.ts",
  reason: "the one wrapping site",
};

const PORT: StructuralExceptionEntry = {
  kind: "file-carve-out",
  clause: "hone/CD-19#import-boundaries",
  file: "src/b.ts",
  reason: "awaiting the port",
};

const TEAM_WIDE: StructuralExceptionEntry = {
  kind: "clause-wide-carve-out",
  clause: "team/TM-1#no-tmp-files",
  reason: "the whole clause is held",
  whyChain: { whys: ["one"] },
};

describe("createExceptionRepository read in the single file", () => {
  it("reads each record of config/exceptions.json with its index there", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value:
        '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-19#import-boundaries", "file": "src/a.ts", "reason": "held by the adapter" }, { "kind": "file-carve-out", "clause": "CD-6#identifier-names", "file": "src/d.ts", "reason": "names from the wire format, “quoted” and \\\\ escaped" }, { "kind": "authorised-location", "clause": "CD-19#import-boundaries", "file": "src/c.ts", "reason": "the one wrapping site" }, { "kind": "file-carve-out", "clause": "hone/CD-19#import-boundaries", "file": "src/b.ts", "reason": "awaiting the port" }, { "kind": "clause-wide-carve-out", "clause": "team/TM-1#no-tmp-files", "reason": "the whole clause is held", "whyChain": { "whys": ["one"] } }] }',
    });
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const repository = createExceptionRepository({
      fileText: { exists, read, write: vi.fn<FileTextPort["write"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect({ entries, asked: exists.mock.calls, read: read.mock.calls }).toEqual({
      asked: [[{ path: "/repo/config/exceptions.json" }], [{ path: "/repo/config/exceptions" }]],
      entries: {
        outcome: "ok",
        value: [
          {
            place: { layout: "single-file", file: "config/exceptions.json", index: 0 },
            entry: ADAPTER,
          },
          {
            place: { layout: "single-file", file: "config/exceptions.json", index: 1 },
            entry: WIRE,
          },
          {
            place: { layout: "single-file", file: "config/exceptions.json", index: 2 },
            entry: WRAPPING,
          },
          {
            place: { layout: "single-file", file: "config/exceptions.json", index: 3 },
            entry: PORT,
          },
          {
            place: { layout: "single-file", file: "config/exceptions.json", index: 4 },
            entry: TEAM_WIDE,
          },
        ],
      },
      read: [[{ path: "/repo/config/exceptions.json" }]],
    });
  });

  it("reads no records, and no file, when neither layout is present", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const read = vi.fn<FileTextPort["read"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read,
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect({ entries, read: read.mock.calls }).toEqual({
      entries: { outcome: "ok", value: [] },
      read: [],
    });
  });

  it("is file-malformed when an entry does not match the records format", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value: '{ "version": 1, "exceptions": [{ "kind": "blanket-waiver" }] }',
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/discipline-exceptions.json",
        detail: {
          kind: "exceptions-file",
          faults: [
            {
              kind: "field-refused",
              path: ["exceptions", 0, "kind"],
              refusal: {
                kind: "value-not-allowed",
                allowed: ["authorised-location", "file-carve-out", "clause-wide-carve-out"],
              },
            },
          ],
        },
      },
    });
  });

  it("is unsupported-version with the found value for a version other than 1", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: '{ "version": 0, "exceptions": [] }' }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: "/repo/discipline-exceptions.json", found: 0 },
    });
  });
});

describe("createExceptionRepository read in the split layout", () => {
  it("reads each record of a rule file with its file and its index there", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [{ name: "file-carve-outs", kind: "directory" }],
      })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cd-19.json", kind: "file" }] });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect({ entries, listed: list.mock.calls }).toEqual({
      listed: [
        [{ path: "/repo/config/exceptions" }],
        [{ path: "/repo/config/exceptions/file-carve-outs" }],
      ],
      entries: {
        outcome: "ok",
        value: [
          {
            place: {
              layout: "split",
              file: "config/exceptions/file-carve-outs/cd-19.json",
              index: 0,
            },
            entry: ADAPTER,
          },
          {
            place: {
              layout: "split",
              file: "config/exceptions/file-carve-outs/cd-19.json",
              index: 1,
            },
            entry: PORT,
          },
        ],
      },
    });
  });

  it("reads the rule files in path order, whatever order their folder lists them in", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const first = { layout: "split", index: 0 } as const;
    const adapterText =
      '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-19#import-boundaries", "file": "src/a.ts", "reason": "held by the adapter" }] }';
    const wireText =
      '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-6#identifier-names", "file": "src/d.ts", "reason": "names from the wire format, “quoted” and \\\\ escaped" }] }';
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: adapterText })
          .mockReturnValueOnce({ outcome: "ok", value: wireText }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "file-carve-outs", kind: "directory" }],
          })
          .mockReturnValueOnce({
            outcome: "ok",
            value: [
              { name: "cd-6.json", kind: "file" },
              { name: "cd-19.json", kind: "file" },
            ],
          }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        {
          place: { ...first, file: "discipline-exceptions/file-carve-outs/cd-19.json" },
          entry: ADAPTER,
        },
        {
          place: { ...first, file: "discipline-exceptions/file-carve-outs/cd-6.json" },
          entry: WIRE,
        },
      ],
    });
  });

  it("reads a rule file kept in the folder named for its rule set", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const teamWideText =
      '{\n  "version": 1,\n  "exceptions": [\n    {\n      "kind": "clause-wide-carve-out",\n      "clause": "team/TM-1#no-tmp-files",\n      "reason": "the whole clause is held",\n      "whyChain": {\n        "whys": [\n          "one"\n        ]\n      }\n    }\n  ]\n}\n';
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: teamWideText }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "clause-wide-carve-outs", kind: "directory" }],
          })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "team", kind: "directory" }] })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "tm-1.json", kind: "file" }] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        {
          place: {
            layout: "split",
            file: "discipline-exceptions/clause-wide-carve-outs/team/tm-1.json",
            index: 0,
          },
          entry: TEAM_WIDE,
        },
      ],
    });
  });

  it.each([
    {
      name: "the one record of two that another rule owns",
      text: '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "CD-6#identifier-names", "file": "src/d.ts" }, { "kind": "file-carve-out", "clause": "CD-19#import-boundaries", "file": "src/a.ts" }] }',
      misplaced: [
        {
          kind: "record-misplaced",
          index: 1,
          record: "file-carve-out",
          clause: "CD-19#import-boundaries",
          belongsIn: "discipline-exceptions/file-carve-outs/cd-19.json",
        },
      ],
    },
    {
      name: "each record another rule or kind owns",
      text: '{ "version": 1, "exceptions": [{ "kind": "file-carve-out", "clause": "hone/CD-19#import-boundaries", "file": "src/b.ts" }, { "kind": "authorised-location", "clause": "CD-6#identifier-names", "file": "src/d.ts", "reason": "wire names" }] }',
      misplaced: [
        {
          kind: "record-misplaced",
          index: 0,
          record: "file-carve-out",
          clause: "hone/CD-19#import-boundaries",
          belongsIn: "discipline-exceptions/file-carve-outs/cd-19.json",
        },
        {
          kind: "record-misplaced",
          index: 1,
          record: "authorised-location",
          clause: "CD-6#identifier-names",
          belongsIn: "discipline-exceptions/authorised-locations/cd-6.json",
        },
      ],
    },
  ] as const)("refuses a file for $name, naming where it belongs", ({ text, misplaced }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "file-carve-outs", kind: "directory" }],
          })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cd-6.json", kind: "file" }] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/discipline-exceptions/file-carve-outs/cd-6.json",
        detail: { kind: "exceptions-file", faults: misplaced },
      },
    });
  });

  it("refuses a file the layout has no place for", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValue({ outcome: "ok", value: [{ name: "notes.md", kind: "file" }] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/config/exceptions/notes.md",
        detail: {
          kind: "exceptions-file",
          faults: [
            {
              kind: "outside-record-folders",
              exceptionsFolder: "config/exceptions",
              recordFolders: ["authorised-locations", "file-carve-outs", "clause-wide-carve-outs"],
              extension: ".json",
            },
          ],
        },
      },
    });
  });

  it("refuses a repository holding both layouts rather than merging them", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const repository = createExceptionRepository({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "records-in-both-layouts",
        path: "/repo/config/exceptions.json",
        folder: "/repo/config/exceptions",
      },
    });
  });
});

describe("createExceptionRepository moveToSplitLayout", () => {
  it("reports each record moved to its rule's file, then the single file removed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const create = vi
      .fn<DirectoryPort["create"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      fileRemoval: { remove },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "ok",
        value: {
          effect: "split",
          writes: [
            { path: "config/exceptions/file-carve-outs/cd-19.json", effect: "written" },
            { path: "config/exceptions.json", effect: "removed" },
          ],
        },
      },
      deleted: [[{ path: "/repo/config/exceptions.json" }]],
    });
  });

  it("writes each record into its rule's file under the folder it is handed, creating that folder first", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const create = vi
      .fn<DirectoryPort["create"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValue("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      fileRemoval: { remove },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    repository.moveToSplitLayout();

    expect({ written: write.mock.calls, created: create.mock.calls }).toEqual({
      written: [
        [
          {
            path: "/repo/config/exceptions/file-carve-outs/cd-19.json",
            text: CARVE_OUTS_19_TEXT,
          },
        ],
      ],
      created: [[{ path: "/repo/config/exceptions/file-carve-outs" }]],
    });
  });

  it("refuses a record whose clause names no discipline, writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const unplaceableText =
      '{\n  "version": 1,\n  "exceptions": [\n    {\n      "kind": "file-carve-out",\n      "clause": "CD-19#import-boundaries",\n      "file": "src/a.ts",\n      "reason": "held by the adapter"\n    },\n    {\n      "kind": "file-carve-out",\n      "clause": "CD-19 import-boundaries",\n      "file": "src/x.ts",\n      "reason": "held by the adapter"\n    }\n  ]\n}\n';
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: unplaceableText }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "/repo/discipline-exceptions.json",
          fault: { kind: "clause-without-discipline", index: 1, clause: "CD-19 import-boundaries" },
        },
      },
      written: [],
      deleted: [],
    });
  });

  it("refuses a records file holding keys beside version and exceptions, naming them and writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const annotatedText =
      '{\n  "$schema": "./discipline-exceptions.schema.json",\n  "version": 1,\n  "notes": "kept by the platform team",\n  "exceptions": [\n    {\n      "kind": "file-carve-out",\n      "clause": "CD-19#import-boundaries",\n      "file": "src/a.ts",\n      "reason": "held by the adapter"\n    }\n  ]\n}\n';
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: annotatedText }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "/repo/config/exceptions.json",
          fault: { kind: "keys-without-place", keys: ["$schema", "notes"] },
        },
      },
      written: [],
      deleted: [],
    });
  });

  it.each([
    {
      state: "already split",
      single: "absent",
      folder: "present",
      outcome: { effect: "already-split", path: "config/exceptions" },
    },
    {
      state: "without records",
      single: "absent",
      folder: "absent",
      outcome: { effect: "no-records", path: "config/exceptions.json" },
    },
    {
      state: "with an empty records file",
      single: "present",
      folder: "absent",
      outcome: { effect: "no-records", path: "config/exceptions.json" },
    },
  ] satisfies readonly {
    readonly state: string;
    readonly single: "present" | "absent";
    readonly folder: "present" | "absent";
    readonly outcome: { readonly effect: string; readonly path: string };
  }[])("leaves a repository $state as it is", ({ single, folder, outcome }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [CONFIG_FILE, CONFIG_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [configFile, configFolder] = paths.value;
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const emptyText = '{ "version": 1, "exceptions": [] }\n';
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce(single)
          .mockReturnValueOnce(folder),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: emptyText }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      exceptionsFile: configFile,
      exceptionsFolder: configFolder,
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: { outcome: "ok", value: outcome },
      written: [],
      deleted: [],
    });
  });

  it("refuses to split while both layouts are present, writing and removing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const pathTexts = [EXCEPTIONS_FILE, EXCEPTIONS_FOLDER] as const;
    const paths = everyOk({ entries: pathTexts, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [exceptionsFile, exceptionsFolder] = paths.value;
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      exceptionsFile,
      exceptionsFolder,
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "failed",
        error: {
          kind: "records-in-both-layouts",
          path: "/repo/discipline-exceptions.json",
          folder: "/repo/discipline-exceptions",
        },
      },
      written: [],
      deleted: [],
    });
  });
});

describe("mapEntryToPlacement", () => {
  it.each([
    { entry: ADAPTER, file: "discipline-exceptions/file-carve-outs/cd-19.json" },
    { entry: PORT, file: "discipline-exceptions/file-carve-outs/cd-19.json" },
    { entry: WRAPPING, file: "discipline-exceptions/authorised-locations/cd-19.json" },
    { entry: TEAM_WIDE, file: "discipline-exceptions/clause-wide-carve-outs/team/tm-1.json" },
    {
      entry: {
        kind: "file-carve-out",
        clause: "CD-7a#nesting",
        file: "src/a.ts",
        reason: "held by the adapter",
      },
      file: "discipline-exceptions/file-carve-outs/cd-7a.json",
    },
  ] satisfies readonly { readonly entry: StructuralExceptionEntry; readonly file: string }[])(
    "keeps a $entry.kind on $entry.clause in $file",
    ({ entry, file }) => {
      const exceptionsFolder = createRepoPath(EXCEPTIONS_FOLDER);
      assert(exceptionsFolder.outcome === "ok");

      const placement = mapEntryToPlacement({ entry, exceptionsFolder: exceptionsFolder.value });

      expect(placement).toEqual({ placed: "yes", file });
    },
  );

  it.each([
    { entry: ADAPTER, file: "config/exceptions/file-carve-outs/cd-19.json" },
    { entry: WRAPPING, file: "config/exceptions/authorised-locations/cd-19.json" },
    { entry: TEAM_WIDE, file: "config/exceptions/clause-wide-carve-outs/team/tm-1.json" },
  ] satisfies readonly { readonly entry: StructuralExceptionEntry; readonly file: string }[])(
    "keeps a $entry.kind on $entry.clause in $file under the folder it is handed",
    ({ entry, file }) => {
      const exceptionsFolder = createRepoPath(CONFIG_FOLDER);
      assert(exceptionsFolder.outcome === "ok");

      const placement = mapEntryToPlacement({ entry, exceptionsFolder: exceptionsFolder.value });

      expect(placement).toEqual({ placed: "yes", file });
    },
  );
});
