import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { RecordsSource } from "../../ports/records/records-source.ts";
import { createBaseReads } from "./base-reads.ts";

describe("createBaseReads", () => {
  it("asks git nothing until a read is made", () => {
    const changesSinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(recordsAtCommit.outcome === "ok");

    const changedSince = vi.fn<GitPort["changedSince"]>();
    const renamedSince = vi.fn<GitPort["renamedSince"]>();

    createBaseReads({
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "in-history",
      },
      repoRoot: absoluteRootOf("/repo"),
      git: { changedSince, renamedSince },
    });

    expect({ changed: changedSince.mock.calls, renamed: renamedSince.mock.calls }).toEqual({
      changed: [],
      renamed: [],
    });
  });

  it("gives each read the base's own unmeasured state, reading nothing, when the base is unmeasured", () => {
    const changedSince = vi.fn<GitPort["changedSince"]>();
    const renamedSince = vi.fn<GitPort["renamedSince"]>();
    const readAt = vi.fn<RecordsSource["readAt"]>();
    const reads = createBaseReads({
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
      },
      repoRoot: absoluteRootOf("/repo"),
      git: { changedSince, renamedSince },
    });

    const read = {
      records: reads.records({ source: { readAt } }),
      renamed: reads.renamed(),
      changes: reads.changes(),
    };

    expect({
      read,
      readAt: readAt.mock.calls,
      changed: changedSince.mock.calls,
      renamedSince: renamedSince.mock.calls,
    }).toEqual({
      read: {
        records: {
          outcome: "ok",
          value: {
            measured: "no",
            base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
          },
        },
        renamed: {
          measured: "no",
          base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
        },
        changes: {
          measured: "no",
          base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
        },
      },
      readAt: [],
      changed: [],
      renamedSince: [],
    });
  });

  it("reads the records where the base reads them, and the renames and changes since the commit it measures changes from", () => {
    const changesSinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(recordsAtCommit.outcome === "ok");

    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [repoPathOf("src/a.ts")] });
    const renamedSince = vi
      .fn<GitPort["renamedSince"]>()
      .mockReturnValue({ outcome: "ok", value: new Map() });
    const readAt = vi
      .fn<RecordsSource["readAt"]>()
      .mockReturnValue({ outcome: "ok", value: { documents: [], unmapped: [] } });
    const reads = createBaseReads({
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "outside-history",
        revision: "origin/main",
      },
      repoRoot: absoluteRootOf("/repo"),
      git: { changedSince, renamedSince },
    });

    const read = {
      records: reads.records({ source: { readAt } }),
      renamed: reads.renamed(),
      changes: reads.changes(),
    };

    expect({
      read,
      readAt: readAt.mock.calls,
      changed: changedSince.mock.calls,
      renamedSince: renamedSince.mock.calls,
    }).toEqual({
      read: {
        records: { outcome: "ok", value: { measured: "yes", documents: [], unmapped: [] } },
        renamed: { measured: "yes", renamed: new Map() },
        changes: {
          measured: "yes",
          paths: new Set(["src/a.ts"]),
          landingRevision: "1234567890abcdef1234567890abcdef12345678",
        },
      },
      readAt: [[{ commit: "1234567890abcdef1234567890abcdef12345678" }]],
      changed: [[{ repoRoot: "/repo", since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
      renamedSince: [[{ repoRoot: "/repo", since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
    });
  });

  it("leaves the changes unmeasured, naming the commit, when git cannot list them", () => {
    const changesSinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(recordsAtCommit.outcome === "ok");

    const reads = createBaseReads({
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "in-history",
      },
      repoRoot: absoluteRootOf("/repo"),
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git diff", detail: "fatal: bad object" },
        }),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
      },
    });

    const changes = reads.changes();

    expect(changes).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        gitMessage: "fatal: bad object",
      },
    });
  });
});
