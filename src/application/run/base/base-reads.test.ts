import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { LandingDirectivesPort } from "../../ports/engine/landing-directives-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { RecordsSource } from "../../ports/records/records-source.ts";
import { createBaseReads } from "./base-reads.ts";

describe("createBaseReads", () => {
  it("asks git nothing until a read is made", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");

    const changedSince = vi.fn<GitPort["changedSince"]>();
    const renamedSince = vi.fn<GitPort["renamedSince"]>();

    createBaseReads({
      base: {
        measured: "yes",
        commit: measuredCommit.value,
        provenance: "in-history",
      },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: { changedSince, renamedSince, textInBase: vi.fn<GitPort["textInBase"]>() },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    expect({ changed: changedSince.mock.calls, renamed: renamedSince.mock.calls }).toEqual({
      changed: [],
      renamed: [],
    });
  });

  it("gives each read the base's own unmeasured state, reading nothing, when the base is unmeasured", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const changedSince = vi.fn<GitPort["changedSince"]>();
    const renamedSince = vi.fn<GitPort["renamedSince"]>();
    const readAt = vi.fn<RecordsSource["readAt"]>();
    const reads = createBaseReads({
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
      },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: { changedSince, renamedSince, textInBase: vi.fn<GitPort["textInBase"]>() },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    const read = {
      records: reads.records({ source: { readAt } }),
      renamed: reads.renamed(),
      changedFiles: reads.changedFiles(),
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
        changedFiles: {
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

  it("reads the records at the base commit, and the renames, changed files and changes since it", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(measuredCommit.outcome === "ok");
    const changed = createRepoPath("src/a.ts");
    assert(changed.outcome === "ok");

    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [changed.value] });
    const renamedSince = vi
      .fn<GitPort["renamedSince"]>()
      .mockReturnValue({ outcome: "ok", value: new Map() });
    const readAt = vi
      .fn<RecordsSource["readAt"]>()
      .mockReturnValue({ outcome: "ok", value: { documents: [], unmapped: [] } });
    const reads = createBaseReads({
      base: { measured: "yes", commit: measuredCommit.value, provenance: "in-history" },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: { changedSince, renamedSince, textInBase: vi.fn<GitPort["textInBase"]>() },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    const read = {
      records: reads.records({ source: { readAt } }),
      renamed: reads.renamed(),
      changedFiles: reads.changedFiles(),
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
        changedFiles: { measured: "yes", paths: new Set(["src/a.ts"]) },
        changes: {
          measured: "yes",
          paths: new Set(["src/a.ts"]),
          landingRevision: "1234567890abcdef1234567890abcdef12345678",
        },
      },
      readAt: [[{ commit: "1234567890abcdef1234567890abcdef12345678" }]],
      changed: [[{ repoRoot: "/repo", since: "1234567890abcdef1234567890abcdef12345678" }]],
      renamedSince: [[{ repoRoot: "/repo", since: "1234567890abcdef1234567890abcdef12345678" }]],
    });
  });

  it("asks git for the changed files once, however often they and the changes are read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");
    const changed = createRepoPath("src/a.ts");
    assert(changed.outcome === "ok");
    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [changed.value] });
    const reads = createBaseReads({
      base: { measured: "yes", commit: measuredCommit.value, provenance: "in-history" },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince,
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    const read = [reads.changedFiles(), reads.changes(), reads.changedFiles()];

    expect(read).toEqual([
      { measured: "yes", paths: new Set(["src/a.ts"]) },
      {
        measured: "yes",
        paths: new Set(["src/a.ts"]),
        landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
      },
      { measured: "yes", paths: new Set(["src/a.ts"]) },
    ]);
    expect(changedSince).toHaveBeenCalledTimes(1);
  });

  it("leaves the changes unmeasured, naming the commit, when git cannot list them", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");

    const reads = createBaseReads({
      base: {
        measured: "yes",
        commit: measuredCommit.value,
        provenance: "in-history",
      },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git diff", detail: "fatal: bad object" },
        }),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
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

  it("reads whether the base commit holds the settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(measuredCommit.outcome === "ok");
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });

    const reads = createBaseReads({
      base: { measured: "yes", commit: measuredCommit.value, provenance: "in-history" },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>(),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase,
      },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    const comparability = reads.comparability();

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "1234567890abcdef1234567890abcdef12345678",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });

  it("gives an unmeasured base as not comparable, asking git nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const textInBase = vi.fn<GitPort["textInBase"]>();

    const reads = createBaseReads({
      base: { measured: "no", base: { state: "not-given" } },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>(),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase,
      },
      directives: { read: vi.fn<LandingDirectivesPort["read"]>() },
    });

    const comparability = reads.comparability();

    expect({ comparability, asked: textInBase.mock.calls }).toEqual({
      comparability: {
        comparable: "no",
        touched: { measured: "no", base: { state: "not-given" } },
      },
      asked: [],
    });
  });
});

describe("createBaseReads, the landing directives", () => {
  it("asks the directives port for the landing of the pairs at the base commit", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const measuredCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(measuredCommit.outcome === "ok");
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const pair = {
      check: "claimed-type#unlisted-cast-site",
      file: order.value,
      landingFile: order.value,
      ruleSet: "hone",
    } as const;
    const read = vi
      .fn<LandingDirectivesPort["read"]>()
      .mockResolvedValue([
        { check: pair.check, file: pair.file, ruleSet: pair.ruleSet, landing: "file-wide" },
      ]);
    const reads = createBaseReads({
      base: { measured: "yes", commit: measuredCommit.value, provenance: "in-history" },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>(),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      },
      directives: { read },
    });

    const landing = await reads.landing({ pairs: [pair], bindings: [], checks: [] });

    expect({ landing, asked: read.mock.calls }).toEqual({
      landing: [
        { check: pair.check, file: pair.file, ruleSet: pair.ruleSet, landing: "file-wide" },
      ],
      asked: [
        [
          {
            pairs: [pair],
            bindings: [],
            checks: [],
            repoRoot: "/repo",
            commit: "1234567890abcdef1234567890abcdef12345678",
          },
        ],
      ],
    });
  });

  it("leaves each pair unread, asking nothing, when the base is unmeasured", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const pair = {
      check: "claimed-type#unlisted-cast-site",
      file: order.value,
      landingFile: order.value,
      ruleSet: "hone",
    } as const;
    const read = vi.fn<LandingDirectivesPort["read"]>();
    const reads = createBaseReads({
      base: { measured: "no", base: { state: "not-given" } },
      repoRoot: repoRoot.value,
      settingsFile: settingsFile.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>(),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      },
      directives: { read },
    });

    const landing = await reads.landing({ pairs: [pair], bindings: [], checks: [] });

    expect({ landing, asked: read.mock.calls }).toEqual({
      landing: [{ check: pair.check, file: pair.file, ruleSet: pair.ruleSet, landing: "unread" }],
      asked: [],
    });
  });
});
