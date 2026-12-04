import { describe, expect, it, vi } from "vitest";

import { type VersionOneReads, versionOneEntriesOf } from "./version-one-entries.ts";

const entriesReading = (request: {
  readonly read: ReturnType<VersionOneReads["readEntries"]>;
}): VersionOneReads["readEntries"] =>
  vi.fn<VersionOneReads["readEntries"]>().mockReturnValue(request.read);

describe("versionOneEntriesOf", () => {
  it("gives the entries the version 1 repository reads at the base, with each as the JSON value it carries", () => {
    expect(
      versionOneEntriesOf({
        readEntries: entriesReading({
          read: {
            outcome: "ok",
            value: [
              {
                kind: "file-carve-out",
                clause: "CD-15#loops",
                file: "src/a.ts",
                reason: "legacy loop",
              },
              {
                kind: "authorised-location",
                clause: "CD-2#cast",
                file: "src/b.ts",
                reason: "kept",
                provenance: { kind: "inherited-debt", source: "old" },
              },
            ],
          },
        }),
        readText: vi.fn<VersionOneReads["readText"]>(),
      }).atBase(),
    ).toEqual({
      outcome: "ok",
      value: [
        {
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "legacy loop",
          },
          carried: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "legacy loop",
          },
        },
        {
          entry: {
            kind: "authorised-location",
            clause: "CD-2#cast",
            file: "src/b.ts",
            reason: "kept",
            provenance: { kind: "inherited-debt", source: "old" },
          },
          carried: {
            kind: "authorised-location",
            clause: "CD-2#cast",
            file: "src/b.ts",
            reason: "kept",
            provenance: { kind: "inherited-debt", source: "old" },
          },
        },
      ],
    });
  });

  it("gives no entry that is not a JSON value", () => {
    expect(
      versionOneEntriesOf({
        readEntries: entriesReading({
          read: {
            outcome: "ok",
            value: [
              {
                kind: "clause-wide-carve-out",
                clause: "CD-15#loops",
                reason: "generated",
                whyChain: () => "not json",
              },
            ],
          },
        }),
        readText: vi.fn<VersionOneReads["readText"]>(),
      }).atBase(),
    ).toEqual({ outcome: "ok", value: [] });
  });

  it("passes on the git failure that stopped the repository reading the base", () => {
    expect(
      versionOneEntriesOf({
        readEntries: entriesReading({
          read: {
            outcome: "failed",
            error: { kind: "git-failed", command: "git ls-tree", detail: "unknown revision" },
          },
        }),
        readText: vi.fn<VersionOneReads["readText"]>(),
      }).atBase(),
    ).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "git ls-tree", detail: "unknown revision" },
    });
  });
});

describe("versionOneEntriesOf reading the selection at the base", () => {
  it("reads the selection the base's disciplines.json holds", () => {
    const readText = vi.fn<VersionOneReads["readText"]>().mockReturnValue({
      outcome: "ok",
      value: {
        presence: "present-in-base",
        text: '{ "version": 1, "ruleSets": {}, "clauses": { "CD-19#import-boundaries": "walker" }, "clauseSettings": { "CD-19#import-boundaries": { "confinedPackages": ["uuid"] } } }',
      },
    });
    const entries = versionOneEntriesOf({
      readEntries: vi.fn<VersionOneReads["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect({ selection, asked: readText.mock.calls }).toEqual({
      selection: {
        outcome: "ok",
        value: {
          presence: "present-in-base",
          selection: {
            version: 1,
            ruleSets: [],
            clauses: [
              [
                { ruleSet: "hone", discipline: "CD-19", clause: "import-boundaries" },
                { state: "run", mechanism: "walker" },
              ],
            ],
            exclude: [],
            eslintConfigRoots: [],
            fileExceptionWhyChains: "required",
            reportOutput: "full",
            assessment: { forfeiture: "this-run" },
            clauseSettings: [
              [
                { ruleSet: "hone", discipline: "CD-19", clause: "import-boundaries" },
                { confinedPackages: ["uuid"] },
              ],
            ],
            checkEditions: "pinned",
          },
        },
      },
      asked: [[{ file: "disciplines.json" }]],
    });
  });

  it("reads no selection when the base holds no disciplines.json", () => {
    const entries = versionOneEntriesOf({
      readEntries: vi.fn<VersionOneReads["readEntries"]>(),
      readText: vi
        .fn<VersionOneReads["readText"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({ outcome: "ok", value: { presence: "absent-from-base" } });
  });

  it("reads the base's disciplines.json that is not JSON as unreadable, never failing", () => {
    const readText = vi.fn<VersionOneReads["readText"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: "{" },
    });
    const entries = versionOneEntriesOf({
      readEntries: vi.fn<VersionOneReads["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({ outcome: "ok", value: { presence: "unreadable-in-base" } });
  });

  it("reads the base's disciplines.json that is no version 1 selection as unreadable, never failing", () => {
    const readText = vi.fn<VersionOneReads["readText"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: '{ "version": 2 }' },
    });
    const entries = versionOneEntriesOf({
      readEntries: vi.fn<VersionOneReads["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({ outcome: "ok", value: { presence: "unreadable-in-base" } });
  });

  it("passes on the git failure that stopped it reading the base's disciplines.json", () => {
    const readText = vi.fn<VersionOneReads["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "git-failed", command: "git show", detail: "unknown revision" },
    });
    const entries = versionOneEntriesOf({
      readEntries: vi.fn<VersionOneReads["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "git show", detail: "unknown revision" },
    });
  });
});
