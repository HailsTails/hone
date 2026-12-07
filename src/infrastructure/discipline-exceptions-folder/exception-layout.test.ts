import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { StructuralExceptionEntry } from "../../domain/records/discipline-exceptions/exception-entry.ts";
import type { FileCarveOutEntry } from "../../domain/records/discipline-exceptions/exception-record.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { createPathPort, type WorkingDirectory } from "../node/path-port.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import { createExceptionRepository, placementOf } from "./exception-layout.ts";

const SINGLE_TEXT = `{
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
      "clause": "CD-6#identifier-names",
      "file": "src/d.ts",
      "reason": "names from the wire format, “quoted” and \\\\ escaped"
    },
    {
      "kind": "authorised-location",
      "clause": "CD-19#import-boundaries",
      "file": "src/c.ts",
      "reason": "the one wrapping site"
    },
    {
      "kind": "file-carve-out",
      "clause": "hone/CD-19#import-boundaries",
      "file": "src/b.ts",
      "reason": "awaiting the port"
    },
    {
      "kind": "clause-wide-carve-out",
      "clause": "team/TM-1#no-tmp-files",
      "reason": "the whole clause is held",
      "whyChain": {
        "whys": [
          "one"
        ]
      }
    }
  ]
}
`;

const TEAM_WIDE_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "clause-wide-carve-out",
      "clause": "team/TM-1#no-tmp-files",
      "reason": "the whole clause is held",
      "whyChain": {
        "whys": [
          "one"
        ]
      }
    }
  ]
}
`;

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

const CARVE_OUTS_6_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-6#identifier-names",
      "file": "src/d.ts",
      "reason": "names from the wire format, “quoted” and \\\\ escaped"
    }
  ]
}
`;

const WIRE_AND_INHERITED_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-6#identifier-names",
      "file": "src/d.ts",
      "reason": "names from the wire format, “quoted” and \\\\ escaped"
    },
    {
      "kind": "file-carve-out",
      "clause": "CD-27#test-body-logic",
      "file": "src/a.test.ts",
      "reason": "inherited"
    }
  ]
}
`;

const INHERITED_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-27#test-body-logic",
      "file": "src/a.test.ts",
      "reason": "inherited"
    }
  ]
}
`;

const CARVE_OUTS_19_AND_SECOND_TEXT = `{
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
    },
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/e.ts",
      "reason": "inherited"
    }
  ]
}
`;

const UNPLACEABLE_TEXT = `{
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
      "clause": "CD-19 import-boundaries",
      "file": "src/x.ts",
      "reason": "held by the adapter"
    }
  ]
}
`;

const ANNOTATED_TEXT = `{
  "$schema": "./discipline-exceptions.schema.json",
  "version": 1,
  "notes": "kept by the platform team",
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    }
  ]
}
`;

const EMPTY_TEXT = `{ "version": 1, "exceptions": [] }
`;

const PORT_ONLY_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "hone/CD-19#import-boundaries",
      "file": "src/b.ts",
      "reason": "awaiting the port"
    }
  ]
}
`;

const CARVE_OUTS_19_ONLY_ADAPTER_TEXT = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    }
  ]
}
`;

const EMPTIED_TEXT = `{
  "version": 1,
  "exceptions": []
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

const INHERITED: FileCarveOutEntry = {
  kind: "file-carve-out",
  clause: "CD-27#test-body-logic",
  file: "src/a.test.ts",
  reason: "inherited",
};

const SECOND_ADAPTER: FileCarveOutEntry = {
  kind: "file-carve-out",
  clause: "CD-19#import-boundaries",
  file: "src/e.ts",
  reason: "inherited",
};

describe("createExceptionRepository read in the single file", () => {
  it("reads each record of discipline-exceptions.json with its index there", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: SINGLE_TEXT });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read,
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect({ entries, read: read.mock.calls }).toEqual({
      entries: {
        outcome: "ok",
        value: [
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
            entry: ADAPTER,
          },
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 1 },
            entry: WIRE,
          },
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 2 },
            entry: WRAPPING,
          },
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 3 },
            entry: PORT,
          },
          {
            place: { layout: "single-file", file: "discipline-exceptions.json", index: 4 },
            entry: TEAM_WIDE,
          },
        ],
      },
      read: [[{ path: "/repo/discipline-exceptions.json" }]],
    });
  });

  it("reads no records, and no file, when neither layout is present", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/discipline-exceptions.json",
        detail:
          "✖ Invalid discriminator value. Expected 'authorised-location' | 'file-carve-out' | 'clause-wide-carve-out'\n  → at exceptions[0].kind",
      },
    });
  });

  it("is unsupported-version with the found value for a version other than 1", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "file-carve-outs", kind: "directory" }],
          })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cd-19.json", kind: "file" }] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        {
          place: {
            layout: "split",
            file: "discipline-exceptions/file-carve-outs/cd-19.json",
            index: 0,
          },
          entry: ADAPTER,
        },
        {
          place: {
            layout: "split",
            file: "discipline-exceptions/file-carve-outs/cd-19.json",
            index: 1,
          },
          entry: PORT,
        },
      ],
    });
  });

  it("reads the rule files in path order, whatever order their folder lists them in", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: CARVE_OUTS_19_ONLY_ADAPTER_TEXT })
          .mockReturnValueOnce({ outcome: "ok", value: CARVE_OUTS_6_TEXT }),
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
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        {
          place: {
            layout: "split",
            file: "discipline-exceptions/file-carve-outs/cd-19.json",
            index: 0,
          },
          entry: ADAPTER,
        },
        {
          place: {
            layout: "split",
            file: "discipline-exceptions/file-carve-outs/cd-6.json",
            index: 0,
          },
          entry: WIRE,
        },
      ],
    });
  });

  it("reads a rule file kept in the folder named for its rule set", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: TEAM_WIDE_TEXT }),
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

  it("refuses a record kept in another rule's or kind's file, naming where it belongs", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/discipline-exceptions/file-carve-outs/cd-6.json",
        detail:
          "exceptions[0] is a file-carve-out on CD-19#import-boundaries, which belongs in discipline-exceptions/file-carve-outs/cd-19.json",
      },
    });
  });

  it("refuses a file the layout has no place for", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/discipline-exceptions/notes.md",
        detail:
          "is not a records file: discipline-exceptions holds only the folders authorised-locations, file-carve-outs, clause-wide-carve-outs, each holding one <discipline>.json for each discipline, inside a folder named for its rule set when that rule set is not hone",
      },
    });
  });

  it("refuses a repository holding both layouts rather than merging them", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const repository = createExceptionRepository({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "records-in-both-layouts",
        path: "/repo/discipline-exceptions.json",
        folder: "/repo/discipline-exceptions",
      },
    });
  });
});

describe("createExceptionRepository add", () => {
  it("appends to discipline-exceptions.json in the single-file layout", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const create = vi.fn<DirectoryPort["create"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_6_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const added = repository.add({ entries: [INHERITED] });

    expect({ added, written: write.mock.calls, created: create.mock.calls }).toEqual({
      added: { outcome: "ok", value: undefined },
      written: [[{ path: "/repo/discipline-exceptions.json", text: WIRE_AND_INHERITED_TEXT }]],
      created: [],
    });
  });

  it("writes a new discipline-exceptions.json when neither layout is present", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const create = vi.fn<DirectoryPort["create"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const added = repository.add({ entries: [INHERITED] });

    expect({ added, written: write.mock.calls, created: create.mock.calls }).toEqual({
      added: { outcome: "ok", value: undefined },
      written: [[{ path: "/repo/discipline-exceptions.json", text: INHERITED_TEXT }]],
      created: [],
    });
  });

  it("appends each record to its rule's file in the split layout, writing a new rule file where none is", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const create = vi
      .fn<DirectoryPort["create"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const added = repository.add({ entries: [INHERITED, SECOND_ADAPTER] });

    expect({ added, written: write.mock.calls, created: create.mock.calls }).toEqual({
      added: { outcome: "ok", value: undefined },
      written: [
        [
          {
            path: "/repo/discipline-exceptions/file-carve-outs/cd-19.json",
            text: CARVE_OUTS_19_AND_SECOND_TEXT,
          },
        ],
        [{ path: "/repo/discipline-exceptions/file-carve-outs/cd-27.json", text: INHERITED_TEXT }],
      ],
      created: [[{ path: "/repo/discipline-exceptions/file-carve-outs" }]],
    });
  });
});

describe("createExceptionRepository remove", () => {
  it("removes a pair's file carve-out from its rule's file in the split layout, keeping every other record's text", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: {
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "file-carve-outs", kind: "directory" }],
          })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cd-19.json", kind: "file" }] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/a.ts"),
        },
      ],
    });

    expect({ removed, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      removed: {
        outcome: "ok",
        value: [{ clause: clauseAddressSchema.parse("CD-19#import-boundaries"), file: "src/a.ts" }],
      },
      written: [
        [{ path: "/repo/discipline-exceptions/file-carve-outs/cd-19.json", text: PORT_ONLY_TEXT }],
      ],
      deleted: [],
    });
  });

  it("deletes a rule's file in the split layout once its last record is gone", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_6_TEXT }),
        write,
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
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-6#identifier-names"),
          file: repoPathOf("src/d.ts"),
        },
      ],
    });

    expect({ removed, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      removed: {
        outcome: "ok",
        value: [{ clause: clauseAddressSchema.parse("CD-6#identifier-names"), file: "src/d.ts" }],
      },
      written: [],
      deleted: [[{ path: "/repo/discipline-exceptions/file-carve-outs/cd-6.json" }]],
    });
  });

  it("removes a pair's file carve-out from discipline-exceptions.json, its clause written with the hone rule set named", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/b.ts"),
        },
      ],
    });

    expect({ removed, written: write.mock.calls }).toEqual({
      removed: {
        outcome: "ok",
        value: [{ clause: clauseAddressSchema.parse("CD-19#import-boundaries"), file: "src/b.ts" }],
      },
      written: [
        [{ path: "/repo/discipline-exceptions.json", text: CARVE_OUTS_19_ONLY_ADAPTER_TEXT }],
      ],
    });
  });

  it("keeps discipline-exceptions.json, holding an empty list, once its last record is gone", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: CARVE_OUTS_19_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/a.ts"),
        },
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/b.ts"),
        },
      ],
    });

    expect({ removed, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      removed: {
        outcome: "ok",
        value: [
          { clause: clauseAddressSchema.parse("CD-19#import-boundaries"), file: "src/a.ts" },
          { clause: clauseAddressSchema.parse("CD-19#import-boundaries"), file: "src/b.ts" },
        ],
      },
      written: [[{ path: "/repo/discipline-exceptions.json", text: EMPTIED_TEXT }]],
      deleted: [],
    });
  });

  it("leaves an authorised location on the pair's clause and file, and a pair no record holds, writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SINGLE_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/c.ts"),
        },
        { clause: clauseAddressSchema.parse("CD-15#loops"), file: repoPathOf("src/a.ts") },
      ],
    });

    expect({ removed, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      removed: { outcome: "ok", value: [] },
      written: [],
      deleted: [],
    });
  });

  it("refuses a repository holding both layouts, writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
    });

    const removed = repository.remove({
      pairs: [
        {
          clause: clauseAddressSchema.parse("CD-19#import-boundaries"),
          file: repoPathOf("src/a.ts"),
        },
      ],
    });

    expect({ removed, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      removed: {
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

describe("createExceptionRepository moveToSplitLayout", () => {
  it("moves each record to its rule's file, in the single file's order, then removes the single file", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({
      split,
      written: write.mock.calls,
      created: create.mock.calls,
      deleted: remove.mock.calls,
    }).toEqual({
      split: {
        outcome: "ok",
        value: {
          effect: "split",
          writes: [
            { path: "discipline-exceptions/file-carve-outs/cd-19.json", effect: "written" },
            { path: "discipline-exceptions.json", effect: "removed" },
          ],
        },
      },
      written: [
        [
          {
            path: "/repo/discipline-exceptions/file-carve-outs/cd-19.json",
            text: CARVE_OUTS_19_TEXT,
          },
        ],
      ],
      created: [[{ path: "/repo/discipline-exceptions/file-carve-outs" }]],
      deleted: [[{ path: "/repo/discipline-exceptions.json" }]],
    });
  });

  it("refuses a record whose clause names no discipline, writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: UNPLACEABLE_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "/repo/discipline-exceptions.json",
          detail:
            'exceptions[1] has the clause "CD-19 import-boundaries", which names no discipline, so no rule\'s file can hold it: ✖ is not a clause address of the form [<ruleSet>/]<discipline>#<clause>; fix its clause or remove it, then split again',
        },
      },
      written: [],
      deleted: [],
    });
  });

  it("refuses a records file holding keys beside version and exceptions, naming them and writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValue({ outcome: "ok", value: ANNOTATED_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
      repoRoot: repoRoot.value,
    });

    const split = repository.moveToSplitLayout();

    expect({ split, written: write.mock.calls, deleted: remove.mock.calls }).toEqual({
      split: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "/repo/discipline-exceptions.json",
          detail:
            'holds the keys "$schema", "notes" beside version and exceptions, and the split layout has no file to keep them in; remove them or keep them elsewhere, then split again',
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
      outcome: { effect: "already-split", path: "discipline-exceptions" },
    },
    {
      state: "without records",
      single: "absent",
      folder: "absent",
      outcome: { effect: "no-records", path: "discipline-exceptions.json" },
    },
    {
      state: "with an empty records file",
      single: "present",
      folder: "absent",
      outcome: { effect: "no-records", path: "discipline-exceptions.json" },
    },
  ] satisfies readonly {
    readonly state: string;
    readonly single: "present" | "absent";
    readonly folder: "present" | "absent";
    readonly outcome: { readonly effect: string; readonly path: string };
  }[])("leaves a repository $state as it is", ({ single, folder, outcome }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const repository = createExceptionRepository({
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce(single)
          .mockReturnValueOnce(folder),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: EMPTY_TEXT }),
        write,
      },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      fileRemoval: { remove },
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

describe("placementOf", () => {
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
      const placement = placementOf({ entry });

      expect(placement).toEqual({ placed: "yes", file });
    },
  );
});
