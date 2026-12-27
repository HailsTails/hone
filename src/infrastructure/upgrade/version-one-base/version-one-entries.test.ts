import { assert, describe, expect, it, vi } from "vitest";

import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { type VersionOneReads, createVersionOneEntries } from "./version-one-entries.ts";

const createEntriesReading = (request: {
  readonly read: ReturnType<VersionOneReads<GitFailure>["readEntries"]>;
}): VersionOneReads<GitFailure>["readEntries"] =>
  vi.fn<VersionOneReads<GitFailure>["readEntries"]>().mockReturnValue(request.read);

describe("createVersionOneEntries", () => {
  it("gives the entries the version 1 repository reads at the base, with each as the JSON value it carries", () => {
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: createEntriesReading({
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
      readText: vi.fn<VersionOneReads<GitFailure>["readText"]>(),
    }).atBase();

    expect(entries).toEqual({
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
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: createEntriesReading({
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
      readText: vi.fn<VersionOneReads<GitFailure>["readText"]>(),
    }).atBase();

    expect(entries).toEqual({ outcome: "ok", value: [] });
  });

  it("passes on the git failure that stopped the repository reading the base", () => {
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");

    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: createEntriesReading({
        read: {
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
          },
        },
      }),
      readText: vi.fn<VersionOneReads<GitFailure>["readText"]>(),
    }).atBase();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git ls-tree",
        fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
      },
    });
  });
});

describe("createVersionOneEntries reading the selection at the base", () => {
  it.each(["walker", "audit"])(
    "reads the selection the base holds at the settings file it is handed, its %s engine as the walker",
    (engine) => {
      const selectionFile = createRepoPath("config/disciplines.json");
      assert(selectionFile.outcome === "ok");
      const importBoundaries = createClauseAddress("CD-19#import-boundaries");
      assert(importBoundaries.outcome === "ok");
      const readText = vi.fn<VersionOneReads<GitFailure>["readText"]>().mockReturnValue({
        outcome: "ok",
        value: {
          presence: "present-in-base",
          text: `{ "version": 1, "ruleSets": {}, "clauses": { "CD-19#import-boundaries": "${engine}" }, "clauseSettings": { "CD-19#import-boundaries": { "confinedPackages": ["uuid"] } } }`,
        },
      });
      const entries = createVersionOneEntries({
        selectionFile: selectionFile.value,
        readEntries: vi.fn<VersionOneReads<GitFailure>["readEntries"]>(),
        readText,
      });
      const clauses = createMemberClauseIndex({
        members: [
          {
            clause: importBoundaries.value,
            choice: { state: "run", mechanism: "walker" },
          },
        ],
      });
      const clauseSettings = createMemberClauseIndex({
        members: [
          {
            clause: importBoundaries.value,
            values: { confinedPackages: ["uuid"] },
          },
        ],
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
              clauses,
              exclude: [],
              eslintConfigRoots: [],
              fileExceptionWhyChains: "required",
              reportOutput: "full",
              assessment: { forfeiture: "this-run" },
              clauseSettings,
              checkEditions: "pinned",
            },
          },
        },
        asked: [[{ file: "config/disciplines.json" }]],
      });
    },
  );

  it("reads no selection when the base holds no disciplines.json", () => {
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: vi.fn<VersionOneReads<GitFailure>["readEntries"]>(),
      readText: vi
        .fn<VersionOneReads<GitFailure>["readText"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({ outcome: "ok", value: { presence: "absent-from-base" } });
  });

  it("reads the base's disciplines.json that is not JSON as unreadable, never failing", () => {
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const readText = vi.fn<VersionOneReads<GitFailure>["readText"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: "{" },
    });
    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: vi.fn<VersionOneReads<GitFailure>["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({ outcome: "ok", value: { presence: "unreadable-in-base" } });
  });

  it.each([
    '{ "version": 2 }',
    '{ "version": 1, "ruleSets": {}, "clauses": {}, "assessment": { "waivedClauses": "not-run" } }',
  ])(
    "reads the base's disciplines.json that is no version 1 selection, %s, as unreadable, never failing",
    (text) => {
      const selectionFile = createRepoPath("disciplines.json");
      assert(selectionFile.outcome === "ok");
      const readText = vi.fn<VersionOneReads<GitFailure>["readText"]>().mockReturnValue({
        outcome: "ok",
        value: { presence: "present-in-base", text },
      });
      const entries = createVersionOneEntries({
        selectionFile: selectionFile.value,
        readEntries: vi.fn<VersionOneReads<GitFailure>["readEntries"]>(),
        readText,
      });

      const selection = entries.selectionAtBase();

      expect(selection).toEqual({ outcome: "ok", value: { presence: "unreadable-in-base" } });
    },
  );

  it("passes on the git failure that stopped it reading the base's disciplines.json", () => {
    const selectionFile = createRepoPath("disciplines.json");
    assert(selectionFile.outcome === "ok");
    const readText = vi.fn<VersionOneReads<GitFailure>["readText"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git show",
        fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
      },
    });
    const entries = createVersionOneEntries({
      selectionFile: selectionFile.value,
      readEntries: vi.fn<VersionOneReads<GitFailure>["readEntries"]>(),
      readText,
    });

    const selection = entries.selectionAtBase();

    expect(selection).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git show",
        fault: { kind: "parser-text", parser: "git", text: "unknown revision" },
      },
    });
  });
});
