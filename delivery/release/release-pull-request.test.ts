import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { CommitRecord, GitHistoryPort } from "../../src/application/ports/git-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { runReleasePullRequest, writeReleaseFiles } from "./release-pull-request.ts";
import type { ReleaseChannel } from "./release-version.ts";

const MODULE_URL = "file:///repo/delivery/release/release-pull-request-command.ts";

const CHANGELOG = "# Changelog\n\nIntro.\n\n## 0.1.0-pre.3\n\n### Fixes\n\n- stage releases\n";

const MANIFEST = '{\n  "version": "0.1.0-pre.3",\n  "private": true\n}\n';

const TAGS = ["v0.1.0-pre.1", "v0.1.0-pre.3", "v0.1.0-pre.2", "backup-pre1-before-rewrite"];

const COMMITS = [
  { parentCount: 1, message: "feat(release): prepare release pull requests (#33)\n\nBody." },
  { parentCount: 1, message: "Keep versions out of the docs (#20)" },
];

const runWithPorts = (request: {
  readonly arguments: readonly string[];
  readonly fileText: FileTextPort;
  readonly history: GitHistoryPort;
}) => {
  const processPort: ProcessPort = {
    arguments: request.arguments,
    writeOut: vi.fn<ProcessPort["writeOut"]>(),
    writeError: vi.fn<ProcessPort["writeError"]>(),
    exitWith: vi.fn<ProcessPort["exitWith"]>(),
  };
  runReleasePullRequest({
    process: processPort,
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" }),
    fileText: request.fileText,
    history: request.history,
    moduleUrl: MODULE_URL,
  });
  return {
    tagReads: vi.mocked(request.history.mergedTags).mock.calls,
    commitReads: vi.mocked(request.history.commitsAfter).mock.calls,
    reads: vi.mocked(request.fileText.read).mock.calls,
    fileWrites: vi.mocked(request.fileText.write).mock.calls,
    writes: vi.mocked(processPort.writeOut).mock.calls,
    errors: vi.mocked(processPort.writeError).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
  };
};

const runWith = (request: {
  readonly arguments: readonly string[];
  readonly changelog: string;
  readonly manifest: string;
  readonly tags: readonly string[];
  readonly commits: readonly CommitRecord[];
  readonly lineCommits: readonly CommitRecord[];
}) =>
  runWithPorts({
    arguments: request.arguments,
    fileText: {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: request.manifest })
        .mockReturnValueOnce({ outcome: "ok", value: request.changelog }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    },
    history: {
      mergedTags: vi
        .fn<GitHistoryPort["mergedTags"]>()
        .mockReturnValue({ outcome: "ok", value: request.tags }),
      commitsAfter: vi
        .fn<GitHistoryPort["commitsAfter"]>()
        .mockReturnValueOnce({ outcome: "ok", value: request.commits })
        .mockReturnValueOnce({ outcome: "ok", value: request.lineCommits }),
    },
  });

const writeWithPorts = (request: {
  readonly requestedChannel: ReleaseChannel | undefined;
  readonly fileText: FileTextPort;
  readonly history: GitHistoryPort;
}) => {
  const prepared = writeReleaseFiles({
    process: {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    },
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" }),
    fileText: request.fileText,
    history: request.history,
    moduleUrl: MODULE_URL,
    requestedChannel: request.requestedChannel,
  });
  return {
    prepared,
    reads: vi.mocked(request.fileText.read).mock.calls,
    fileWrites: vi.mocked(request.fileText.write).mock.calls,
  };
};

const writeWith = (request: {
  readonly requestedChannel: ReleaseChannel | undefined;
  readonly changelog: string;
  readonly manifest: string;
  readonly tags: readonly string[];
  readonly commits: readonly CommitRecord[];
  readonly lineCommits: readonly CommitRecord[];
}) =>
  writeWithPorts({
    requestedChannel: request.requestedChannel,
    fileText: {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: request.manifest })
        .mockReturnValueOnce({ outcome: "ok", value: request.changelog }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    },
    history: {
      mergedTags: vi
        .fn<GitHistoryPort["mergedTags"]>()
        .mockReturnValue({ outcome: "ok", value: request.tags }),
      commitsAfter: vi
        .fn<GitHistoryPort["commitsAfter"]>()
        .mockReturnValueOnce({ outcome: "ok", value: request.commits })
        .mockReturnValueOnce({ outcome: "ok", value: request.lineCommits }),
    },
  });

describe("runReleasePullRequest preparing a release", () => {
  it("reads the subjects merged since the latest release tag, and since the release its line is sized from, at the repository root", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect(run.tagReads).toEqual([[{ repoRoot: "/repo", pattern: "v*" }]]);
    expect(run.commitReads).toEqual([
      [{ repoRoot: "/repo", revision: "v0.1.0-pre.3" }],
      [{ repoRoot: "/repo", revision: "v0.1.0-pre.1" }],
    ]);
  });

  it("writes the next pre-release's section into the changelog and its version into package.json", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect(run.fileWrites).toEqual([
      [
        {
          path: "/repo/CHANGELOG.md",
          text: "# Changelog\n\nIntro.\n\n## 0.1.0-pre.4\n\n### Features\n\n- release: prepare release pull requests (#33)\n\n### Other changes\n\n- Keep versions out of the docs (#20)\n\n## 0.1.0-pre.3\n\n### Fixes\n\n- stage releases\n",
        },
      ],
      [
        {
          path: "/repo/package.json",
          text: '{\n  "version": "0.1.0-pre.4",\n  "private": true\n}\n',
        },
      ],
    ]);
    expect(run.writes).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: \D*\b0\.1\.0-pre\.3\b\D*\b0\.1\.0-pre\.4\b[^\d\n]*\bminor\b[^\d\n]*\bpre-release\b[^\d\n]*\b2\b[^\d\n]*\bv0\.1\.0-pre\.1\b[^\d\n]*\b2\b[^\d\n]*\bv0\.1\.0-pre\.3\b[^\d\n]*\bCHANGELOG\.md\b[^\n]*\bpackage\.json\b/u,
          ),
        },
      ],
    ]);
    expect(run.exits).toEqual([[{ code: 0 }]]);
  });

  it("warns about each subject that is not conventional, which it lists as a patch under other changes", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect(run.errors).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: "Keep versions out of the docs \(#20\)" [^\n]*\bOther changes\b[^\n]*\bpatch\b/u,
          ),
        },
      ],
    ]);
  });

  it("escapes an invisible control in a subject it warns about", () => {
    const commits = [{ parentCount: 1, message: "Keep\u202Eversions" }];

    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits,
      lineCommits: commits,
    });

    expect(run.errors).toEqual([
      [{ text: expect.stringMatching(/^release-pull-request: "Keep\\u202eversions" /u) }],
    ]);
  });

  it("warns that a subject that is not conventional but carries a breaking footer counts as a major", () => {
    const squashedWithFooter = {
      parentCount: 1,
      message: "Squashed without a conventional title\n\nBREAKING CHANGE: renamed a key",
    };

    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [squashedWithFooter],
      lineCommits: [squashedWithFooter],
    });

    expect(run.errors).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: "Squashed without a conventional title" [^\n]*\bBreaking changes\b[^\n]*\bmajor\b/u,
          ),
        },
      ],
    ]);
    expect(run.fileWrites[1]).toEqual([
      {
        path: "/repo/package.json",
        text: '{\n  "version": "1.0.0-pre.1",\n  "private": true\n}\n',
      },
    ]);
  });

  it("counts a single subject in the singular", () => {
    const fix = { parentCount: 1, message: "fix: one" };

    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [fix],
      lineCommits: [fix],
    });

    expect(run.writes).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: \D*\b0\.1\.0-pre\.3\b\D*\b0\.1\.0-pre\.4\b[^\d\n]*\bpatch\b[^\d\n]*\bpre-release\b[^\d\n]*\b1 subject\b[^\d\n]*\bv0\.1\.0-pre\.1\b[^\d\n]*\b1 subject\b[^\d\n]*\bv0\.1\.0-pre\.3\b[^\d\n]*\bCHANGELOG\.md\b[^\n]*\bpackage\.json\b/u,
          ),
        },
      ],
    ]);
  });

  it("finishes a pre-release on the stable channel when asked", () => {
    const run = runWith({
      arguments: ["stable"],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect(run.fileWrites).toEqual([
      [
        {
          path: "/repo/CHANGELOG.md",
          text: "# Changelog\n\nIntro.\n\n## 0.1.0\n\n### Features\n\n- release: prepare release pull requests (#33)\n\n### Fixes\n\n- stage releases\n\n### Other changes\n\n- Keep versions out of the docs (#20)\n",
        },
      ],
      [{ path: "/repo/package.json", text: '{\n  "version": "0.1.0",\n  "private": true\n}\n' }],
    ]);
  });
});

const squashed = (message: string): CommitRecord => ({ parentCount: 1, message });

const COMMITS_SINCE_PRE_5 = [
  squashed(
    "fix: reserve not-adopted from mechanism ids and make its refusals say what to do (#85)",
  ),
  squashed(
    "fix: name every missing ESLint peer, the broken ESLint config and its fix, and cap report snippets (#83)",
  ),
  squashed(
    "build(deps): bump zod from 4.4.3 to 4.6.6 in the npm_and_yarn group across 1 directory (#54)",
  ),
  squashed("docs: give every rule a spirit page and move check mechanics to CHECKS.md (#87)"),
  squashed("docs: an assessment of what each high-count clause means, written at adoption (#90)"),
  squashed(
    "feat!: let a clause be adopted with its mechanism not run, and remove assessment.waivedClauses and --waived-clauses (#92)",
  ),
  squashed(
    "fix(eslint): treat files under a broken nested ESLint config that a governing config ignores as ignored, as the team's ESLint does (#91)",
  ),
  squashed(
    "feat: point each failing clause at its assessment section and its rule's Spirit at the end of a red check (#93)",
  ),
  squashed(
    "feat(eslint)!: write a projection slice per config root, with core-validated eslintConfigRoots (#86)",
  ),
  squashed("fix: say why a check could not measure and what to run next (#94)"),
  squashed(
    "feat(cli)!: add --help and --version, word argument errors for the person typing, and document every printed line in a tested output contract (#96)",
  ),
  squashed("docs: state how config files and clause mechanisms change across versions (#108)"),
  squashed("test: install every install-proof consumer with pnpm (#105)"),
  squashed(
    "feat!: let file records hold inline disables and TypeScript directives, and judge lint-script options by effect (#97)",
  ),
  squashed(
    "feat(eslint)!: add CD-2#non-null-assertions for non-null and definite assignment assertions (#109)",
  ),
  squashed("chore: release 0.1.0-pre.6 (#111)"),
  squashed(
    "ci(release): release on merge of the release pull request instead of a hand-pushed tag (#116)",
  ),
  squashed(
    "feat: export folderScope and an experimental testing entry so a team can test its audit pieces from the package (#117)",
  ),
  squashed("chore: release 0.1.0-pre.7 (#119)"),
];

const SIZING_CHANGE = squashed("ci(release): size every release by plain semver (#120)");

const manifestAt = (request: { readonly version: string }): string =>
  `{\n  "version": "${request.version}",\n  "private": true\n}\n`;

describe("runReleasePullRequest finishing the 0.1.0 pre-release line", () => {
  const runFromPre7 = (request: { readonly arguments: readonly string[] }) =>
    runWith({
      arguments: request.arguments,
      changelog: "# Changelog\n\n## 0.1.0-pre.7\n\n### Fixes\n\n- an earlier fix\n",
      manifest: manifestAt({ version: "0.1.0-pre.7" }),
      tags: ["v0.1.0-pre.5", "v0.1.0-pre.6", "v0.1.0-pre.7"],
      commits: [SIZING_CHANGE],
      lineCommits: [...COMMITS_SINCE_PRE_5, SIZING_CHANGE],
    });

  it("releases 1.0.0 when asked for the stable release, since the line holds breaking changes", () => {
    const run = runFromPre7({ arguments: ["stable"] });

    expect({ fileWrites: run.fileWrites, writes: run.writes, exits: run.exits }).toEqual({
      fileWrites: [
        [
          {
            path: "/repo/CHANGELOG.md",
            text: "# Changelog\n\n## 1.0.0\n\n### Fixes\n\n- an earlier fix\n\n### Other changes\n\n- release: size every release by plain semver (#120)\n",
          },
        ],
        [{ path: "/repo/package.json", text: manifestAt({ version: "1.0.0" }) }],
      ],
      writes: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: \D*\b0\.1\.0-pre\.7\b\D*\b1\.0\.0\b[^\d\n]*\bmajor\b[^\d\n]*\bstable\b[^\d\n]*\b20\b[^\d\n]*\bv0\.1\.0-pre\.5\b[^\d\n]*\b1\b[^\d\n]*\bv0\.1\.0-pre\.7\b[^\d\n]*\b1\b[^\d\n]*\bCHANGELOG\.md\b[^\n]*\bpackage\.json\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
    expect(run.commitReads).toEqual([
      [{ repoRoot: "/repo", revision: "v0.1.0-pre.7" }],
      [{ repoRoot: "/repo", revision: "v0.1.0-pre.5" }],
    ]);
  });

  it("starts 1.0.0's pre-release line when no channel is asked for, staying on the latest tag's channel", () => {
    const run = runFromPre7({ arguments: [] });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: "1.0.0-pre.1" }) },
    ]);
  });
});

describe("runReleasePullRequest finishing a pre-release line with sections in the changelog", () => {
  it("folds the line's pre-release sections into the stable section, leaves no pre-release heading, and counts the folded entries", () => {
    const third = squashed("fix: third (#3)");

    const run = runWith({
      arguments: ["stable"],
      changelog:
        "# Changelog\n\n## 2.0.0-pre.2\n\n### Fixes\n\n- second (#2)\n\n## 2.0.0-pre.1\n\n### Breaking changes\n\n- first (#1)\n\n## 1.0.0\n\nOld.\n",
      manifest: manifestAt({ version: "2.0.0-pre.2" }),
      tags: ["v1.0.0", "v2.0.0-pre.1", "v2.0.0-pre.2"],
      commits: [third],
      lineCommits: [squashed("feat!: first (#1)"), squashed("fix: second (#2)"), third],
    });

    expect({ fileWrites: run.fileWrites, writes: run.writes }).toEqual({
      fileWrites: [
        [
          {
            path: "/repo/CHANGELOG.md",
            text: "# Changelog\n\n## 2.0.0\n\n### Breaking changes\n\n- first (#1)\n\n### Fixes\n\n- second (#2)\n- third (#3)\n\n## 1.0.0\n\nOld.\n",
          },
        ],
        [{ path: "/repo/package.json", text: manifestAt({ version: "2.0.0" }) }],
      ],
      writes: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: \D*\b2\.0\.0-pre\.2\b\D*\b2\.0\.0\b[^\d\n]*\bmajor\b[^\d\n]*\bstable\b[^\d\n]*\b3\b[^\d\n]*\bv1\.0\.0\b[^\d\n]*\b1\b[^\d\n]*\bv2\.0\.0-pre\.2\b[^\d\n]*\b2\b[^\d\n]*\bCHANGELOG\.md\b[^\n]*\bpackage\.json\b/u,
            ),
          },
        ],
      ],
    });
  });

  it("promotes the line to its stable version when nothing is merged since its latest pre-release", () => {
    const run = runWith({
      arguments: ["stable"],
      changelog:
        "# Changelog\n\n## 2.0.0-pre.2\n\n### Fixes\n\n- second (#2)\n\n## 2.0.0-pre.1\n\n### Breaking changes\n\n- first (#1)\n\n## 1.0.0\n\nOld.\n",
      manifest: manifestAt({ version: "2.0.0-pre.2" }),
      tags: ["v1.0.0", "v2.0.0-pre.1", "v2.0.0-pre.2"],
      commits: [],
      lineCommits: [squashed("feat!: first (#1)"), squashed("fix: second (#2)")],
    });

    expect(run.fileWrites).toEqual([
      [
        {
          path: "/repo/CHANGELOG.md",
          text: "# Changelog\n\n## 2.0.0\n\n### Breaking changes\n\n- first (#1)\n\n### Fixes\n\n- second (#2)\n\n## 1.0.0\n\nOld.\n",
        },
      ],
      [{ path: "/repo/package.json", text: manifestAt({ version: "2.0.0" }) }],
    ]);
    expect(run.writes).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: \D*\b2\.0\.0-pre\.2\b\D*\b2\.0\.0\b[^\d\n]*\bmajor\b[^\d\n]*\bstable\b[^\d\n]*\b2\b[^\d\n]*\bv1\.0\.0\b[^\d\n]*\b0\b[^\d\n]*\bv2\.0\.0-pre\.2\b[^\d\n]*\b2\b[^\d\n]*\bCHANGELOG\.md\b[^\n]*\bpackage\.json\b/u,
          ),
        },
      ],
    ]);
    expect(run.exits).toEqual([[{ code: 0 }]]);
  });
});

describe("runReleasePullRequest from the stable 1.0.0", () => {
  const runFrom100 = (request: {
    readonly arguments: readonly string[];
    readonly commits: readonly CommitRecord[];
  }) =>
    runWith({
      arguments: request.arguments,
      changelog: "# Changelog\n\n## 1.0.0\n\n### Fixes\n\n- an earlier fix\n",
      manifest: manifestAt({ version: "1.0.0" }),
      tags: ["v0.1.0-pre.7", "v1.0.0"],
      commits: request.commits,
      lineCommits: request.commits,
    });

  it.each([
    { commits: [squashed("fix: one (#1)"), squashed("docs: two (#2)")], next: "1.0.1" },
    { commits: [squashed("fix: one (#1)"), squashed("feat: two (#2)")], next: "1.1.0" },
    { commits: [squashed("feat: one (#1)"), squashed("fix!: two (#2)")], next: "2.0.0" },
    { commits: [squashed("fix: one (#1)\n\nBREAKING CHANGE: renamed a key")], next: "2.0.0" },
  ])("releases $next on the stable channel by default", ({ commits, next }) => {
    const run = runFrom100({ arguments: [], commits });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: next }) },
    ]);
  });

  it.each([
    { commits: [squashed("fix: one (#1)")], next: "1.0.1-pre.1" },
    { commits: [squashed("feat: one (#1)")], next: "1.1.0-pre.1" },
    { commits: [squashed("feat!: one (#1)")], next: "2.0.0-pre.1" },
  ])("starts a pre-release line at $next when asked", ({ commits, next }) => {
    const run = runFrom100({ arguments: ["pre-release"], commits });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: next }) },
    ]);
  });
});

describe("runReleasePullRequest on a pre-release line after 1.0.0", () => {
  const runOn110Pre1 = (request: {
    readonly arguments: readonly string[];
    readonly latest: CommitRecord;
  }) =>
    runWith({
      arguments: request.arguments,
      changelog: "# Changelog\n\n## 1.1.0-pre.1\n\n### Fixes\n\n- an earlier fix\n",
      manifest: manifestAt({ version: "1.1.0-pre.1" }),
      tags: ["v1.0.0", "v1.1.0-pre.1"],
      commits: [request.latest],
      lineCommits: [squashed("feat: one (#1)"), request.latest],
    });

  it("moves to the next pre-release number while the line's changes since 1.0.0 fit the minor it is numbered towards", () => {
    const run = runOn110Pre1({ arguments: [], latest: squashed("fix: two (#2)") });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: "1.1.0-pre.2" }) },
    ]);
  });

  it("finishes the line as 1.1.0 when asked for the stable release", () => {
    const run = runOn110Pre1({ arguments: ["stable"], latest: squashed("fix: two (#2)") });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: "1.1.0" }) },
    ]);
  });

  it("starts 2.0.0's line when a breaking change lands", () => {
    const run = runOn110Pre1({ arguments: [], latest: squashed("fix!: two (#2)") });

    expect(run.fileWrites[1]).toEqual([
      { path: "/repo/package.json", text: manifestAt({ version: "2.0.0-pre.1" }) },
    ]);
  });
});

describe("writeReleaseFiles refusing on the repository's state", () => {
  it("refuses to prepare a release with no subjects since the tag on the tag's own channel", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [],
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "channel-unchanged", tag: "v0.1.0-pre.3", channel: "pre-release" },
      },
    });
  });

  it("refuses when package.json is not at the latest release's version", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: '{ "version": "0.1.0-pre.4" }\n',
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: {
          kind: "manifest-version-moved",
          manifestVersion: "0.1.0-pre.4",
          tag: "v0.1.0-pre.3",
          releasedVersion: "0.1.0-pre.3",
        },
      },
    });
  });

  it("refuses when the changelog already has the next version", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: `${CHANGELOG}\n## 0.1.0-pre.4\n`,
      manifest: MANIFEST,
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: { outcome: "failed", error: { kind: "section-present", version: "0.1.0-pre.4" } },
    });
  });

  it("refuses when no release tag is merged", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["backup-pre1-before-rewrite"],
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: { outcome: "failed", error: { kind: "release-tag-missing" } },
    });
  });

  it("refuses, naming each merge commit by its first line in order, when the history since the tag is not linear", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [
        { parentCount: 1, message: "fix: one (#41)" },
        { parentCount: 2, message: "Merge one\n\nBody." },
        { parentCount: 2, message: "Merge two" },
      ],
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one", "Merge two"] },
      },
    });
  });

  it("refuses a history since the tag holding a single merge commit", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [
        { parentCount: 1, message: "fix: one (#41)" },
        { parentCount: 2, message: "Merge one" },
      ],
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one"] },
      },
    });
  });

  it("refuses a further pre-release when nothing is merged since the latest pre-release", () => {
    const written = writeWith({
      requestedChannel: "pre-release",
      changelog:
        "# Changelog\n\n## 2.0.0-pre.2\n\n### Fixes\n\n- second (#2)\n\n## 2.0.0-pre.1\n\n### Breaking changes\n\n- first (#1)\n\n## 1.0.0\n\nOld.\n",
      manifest: manifestAt({ version: "2.0.0-pre.2" }),
      tags: ["v1.0.0", "v2.0.0-pre.1", "v2.0.0-pre.2"],
      commits: [],
      lineCommits: [squashed("feat!: first (#1)"), squashed("fix: second (#2)")],
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "channel-unchanged", tag: "v2.0.0-pre.2", channel: "pre-release" },
      },
    });
  });

  it.each<{ readonly requestedChannel: ReleaseChannel | undefined }>([
    { requestedChannel: undefined },
    { requestedChannel: "pre-release" },
  ])(
    "refuses with nothing merged since it, whatever the channel, for the channel $requestedChannel",
    ({ requestedChannel }) => {
      const written = writeWith({
        requestedChannel,
        changelog: "# Changelog\n\n## 1.0.0\n\n### Fixes\n\n- an earlier fix\n",
        manifest: manifestAt({ version: "1.0.0" }),
        tags: ["v0.1.0-pre.7", "v1.0.0"],
        commits: [],
        lineCommits: [],
      });

      expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
        fileWrites: [],
        prepared: { outcome: "failed", error: { kind: "line-unchanged", tag: "v1.0.0" } },
      });
    },
  );

  it("refuses a release with nothing merged since its latest tag that stays on that tag's channel", () => {
    const nothingSinceLatest = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["v1.0.0"],
      commits: [],
      lineCommits: COMMITS,
    });

    expect(nothingSinceLatest.prepared).toEqual({
      outcome: "failed",
      error: { kind: "channel-unchanged", tag: "v1.0.0", channel: "stable" },
    });
  });

  it("refuses with the tag the line is sized from when nothing is merged since it", () => {
    const written = writeWith({
      requestedChannel: "stable",
      changelog: CHANGELOG,
      manifest: manifestAt({ version: "1.1.0-pre.1" }),
      tags: ["v1.0.0", "v1.1.0-pre.1"],
      commits: [],
      lineCommits: [],
    });

    expect(written.prepared).toEqual({
      outcome: "failed",
      error: { kind: "line-unchanged", tag: "v1.0.0" },
    });
  });

  it("refuses a package.json that holds the version field more than once", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: '{\n  "version": "0.1.0-pre.3",\n  "config": { "version": "0.1.0-pre.3" }\n}\n',
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "version-field-not-once", version: "0.1.0-pre.3" },
      },
    });
  });

  it("refuses when package.json has no version it can read", () => {
    const written = writeWith({
      requestedChannel: undefined,
      changelog: CHANGELOG,
      manifest: '{ "private": true }\n',
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect(written.prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-version-unread",
        failure: { kind: "manifest-invalid", detail: expect.stringContaining("version") },
      },
    });
  });
});

describe("writeReleaseFiles putting back what it wrote", () => {
  const WRITTEN: ReturnType<FileTextPort["write"]> = { outcome: "ok", value: undefined };
  const REFUSED: ReturnType<FileTextPort["write"]> = {
    outcome: "failed",
    error: { kind: "unwritable", path: "/repo/package.json", detail: "EACCES" },
  };

  it.each([
    {
      write: vi.fn<FileTextPort["write"]>().mockReturnValueOnce(REFUSED),
      restoration: { kind: "nothing-changed" },
    },
    {
      write: vi
        .fn<FileTextPort["write"]>()
        .mockReturnValueOnce(WRITTEN)
        .mockReturnValueOnce(REFUSED)
        .mockReturnValueOnce(WRITTEN),
      restoration: { kind: "restored" },
    },
    {
      write: vi
        .fn<FileTextPort["write"]>()
        .mockReturnValueOnce(WRITTEN)
        .mockReturnValueOnce(REFUSED)
        .mockReturnValueOnce(REFUSED),
      restoration: { kind: "unrestored", paths: ["/repo/CHANGELOG.md"] },
    },
  ])("refuses with the write's failure and says $restoration.kind", ({ write, restoration }) => {
    const written = writeWithPorts({
      requestedChannel: undefined,
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
          .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write,
      },
      history: {
        mergedTags: vi
          .fn<GitHistoryPort["mergedTags"]>()
          .mockReturnValue({ outcome: "ok", value: TAGS }),
        commitsAfter: vi
          .fn<GitHistoryPort["commitsAfter"]>()
          .mockReturnValue({ outcome: "ok", value: COMMITS }),
      },
    });

    expect(written.prepared).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritten", path: "/repo/package.json", detail: "EACCES", restoration },
    });
  });

  it("restores every file it wrote when a later write fails", () => {
    const written = writeWithPorts({
      requestedChannel: undefined,
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
          .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi
          .fn<FileTextPort["write"]>()
          .mockReturnValueOnce(WRITTEN)
          .mockReturnValueOnce(REFUSED)
          .mockReturnValueOnce(WRITTEN),
      },
      history: {
        mergedTags: vi
          .fn<GitHistoryPort["mergedTags"]>()
          .mockReturnValue({ outcome: "ok", value: TAGS }),
        commitsAfter: vi
          .fn<GitHistoryPort["commitsAfter"]>()
          .mockReturnValue({ outcome: "ok", value: COMMITS }),
      },
    });

    expect(written.fileWrites).toEqual([
      [
        {
          path: "/repo/CHANGELOG.md",
          text: "# Changelog\n\nIntro.\n\n## 0.1.0-pre.4\n\n### Features\n\n- release: prepare release pull requests (#33)\n\n### Other changes\n\n- Keep versions out of the docs (#20)\n\n## 0.1.0-pre.3\n\n### Fixes\n\n- stage releases\n",
        },
      ],
      [
        {
          path: "/repo/package.json",
          text: '{\n  "version": "0.1.0-pre.4",\n  "private": true\n}\n',
        },
      ],
      [{ path: "/repo/CHANGELOG.md", text: CHANGELOG }],
    ]);
  });
});

describe("writeReleaseFiles refusing on port failures", () => {
  it("refuses with git's failure when git fails", () => {
    const written = writeWithPorts({
      requestedChannel: undefined,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      history: {
        mergedTags: vi
          .fn<GitHistoryPort["mergedTags"]>()
          .mockReturnValue({ outcome: "ok", value: TAGS }),
        commitsAfter: vi.fn<GitHistoryPort["commitsAfter"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git log",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        }),
      },
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: {
          kind: "git-failed",
          failure: {
            kind: "git-failed",
            command: "git log",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        },
      },
    });
  });

  it("refuses with git's failure when git cannot list the release tags", () => {
    const written = writeWithPorts({
      requestedChannel: undefined,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      history: {
        mergedTags: vi.fn<GitHistoryPort["mergedTags"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git tag --merged",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
          },
        }),
        commitsAfter: vi.fn<GitHistoryPort["commitsAfter"]>(),
      },
    });

    expect({ fileWrites: written.fileWrites, prepared: written.prepared }).toEqual({
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: {
          kind: "git-failed",
          failure: {
            kind: "git-failed",
            command: "git tag --merged",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
          },
        },
      },
    });
  });

  it("refuses with the file and its failure when a file cannot be read", () => {
    const written = writeWithPorts({
      requestedChannel: undefined,
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
          .mockReturnValueOnce({
            outcome: "failed",
            error: { kind: "unreadable", path: "/repo/CHANGELOG.md", detail: "ENOENT" },
          }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      history: {
        mergedTags: vi
          .fn<GitHistoryPort["mergedTags"]>()
          .mockReturnValue({ outcome: "ok", value: TAGS }),
        commitsAfter: vi
          .fn<GitHistoryPort["commitsAfter"]>()
          .mockReturnValue({ outcome: "ok", value: COMMITS }),
      },
    });

    expect(written).toEqual({
      reads: [[{ path: "/repo/package.json" }], [{ path: "/repo/CHANGELOG.md" }]],
      fileWrites: [],
      prepared: {
        outcome: "failed",
        error: { kind: "file-unread", path: "/repo/CHANGELOG.md", detail: "ENOENT" },
      },
    });
  });
});

describe("writeReleaseFiles unable to find the repository", () => {
  const path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

  it.each([
    {
      failing: "the script cannot be located",
      stubbed: {
        ...path,
        fromFileUrl: vi.fn<PathPort["fromFileUrl"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "not-a-file-url", url: MODULE_URL, detail: "no such module" },
        }),
      },
      refusal: { kind: "script-unlocated", url: MODULE_URL, detail: "no such module" },
    },
    {
      failing: "the repository root cannot be resolved",
      stubbed: {
        ...path,
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "working-directory-unusable", path: "/unusable/root" },
        }),
      },
      refusal: {
        kind: "root-unresolved",
        failure: { kind: "working-directory-unusable", path: "/unusable/root" },
      },
    },
  ])("refuses with what failed when $failing, and reads nothing", ({ stubbed, refusal }) => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const prepared = writeReleaseFiles({
      process: {
        arguments: [],
        writeOut: vi.fn<ProcessPort["writeOut"]>(),
        writeError: vi.fn<ProcessPort["writeError"]>(),
        exitWith: vi.fn<ProcessPort["exitWith"]>(),
      },
      path: stubbed,
      fileText,
      history: {
        mergedTags: vi.fn<GitHistoryPort["mergedTags"]>(),
        commitsAfter: vi.fn<GitHistoryPort["commitsAfter"]>(),
      },
      moduleUrl: MODULE_URL,
      requestedChannel: undefined,
    });

    const reads = vi.mocked(fileText.read).mock.calls;

    expect({ reads, prepared }).toEqual({
      reads: [],
      prepared: { outcome: "failed", error: refusal },
    });
  });
});

describe("runReleasePullRequest refusing", () => {
  it("prints the refusal, writes no file and exits 1", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["backup-pre1-before-rewrite"],
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({
      fileWrites: run.fileWrites,
      writes: run.writes,
      errors: run.errors,
      exits: run.exits,
    }).toEqual({
      fileWrites: [],
      writes: [],
      errors: [[{ text: "release-pull-request: no release tag v<version> is merged into HEAD\n" }]],
      exits: [[{ code: 1 }]],
    });
  });

  it.each([[["beta"]], [["stable", "stable"]], [["", "stable"]]])(
    "exits 2 with its usage for the arguments %j",
    (releaseArguments) => {
      const run = runWith({
        arguments: releaseArguments,
        changelog: CHANGELOG,
        manifest: MANIFEST,
        tags: TAGS,
        commits: COMMITS,
        lineCommits: COMMITS,
      });

      expect({ fileWrites: run.fileWrites, errors: run.errors, exits: run.exits }).toEqual({
        fileWrites: [],
        errors: [[{ text: "usage: release-pull-request [pre-release|stable]\n" }]],
        exits: [[{ code: 2 }]],
      });
    },
  );
});
