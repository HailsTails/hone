import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { CommitRecord, GitHistoryPort } from "../../src/application/ports/git-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { runReleasePullRequest } from "./release-pull-request.ts";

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

  it("refuses a further pre-release when nothing is merged since the latest pre-release", () => {
    const run = runWith({
      arguments: ["pre-release"],
      changelog:
        "# Changelog\n\n## 2.0.0-pre.2\n\n### Fixes\n\n- second (#2)\n\n## 2.0.0-pre.1\n\n### Breaking changes\n\n- first (#1)\n\n## 1.0.0\n\nOld.\n",
      manifest: manifestAt({ version: "2.0.0-pre.2" }),
      tags: ["v1.0.0", "v2.0.0-pre.1", "v2.0.0-pre.2"],
      commits: [],
      lineCommits: [squashed("feat!: first (#1)"), squashed("fix: second (#2)")],
    });

    expect({
      fileWrites: run.fileWrites,
      writes: run.writes,
      errors: run.errors,
      exits: run.exits,
    }).toEqual({
      fileWrites: [],
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: \D*\bv2\.0\.0-pre\.2\b[^\n]*\bpre-release\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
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

  it.each([[[]], [["pre-release"]]])(
    "refuses with nothing merged since it, whatever the channel, for the arguments %j",
    (releaseArguments) => {
      const run = runFrom100({ arguments: releaseArguments, commits: [] });

      expect({
        fileWrites: run.fileWrites,
        writes: run.writes,
        errors: run.errors,
        exits: run.exits,
      }).toEqual({
        fileWrites: [],
        writes: [],
        errors: [
          [
            {
              text: expect.stringMatching(/^release-pull-request: \D*\bv1\.0\.0\b/u),
            },
          ],
        ],
        exits: [[{ code: 1 }]],
      });
    },
  );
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

describe("runReleasePullRequest refusing on the repository's state", () => {
  it("refuses to prepare a release with no subjects since the tag on the tag's own channel", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [],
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
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: \D*\bv0\.1\.0-pre\.3\b[^\n]*\bpre-release\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses when package.json is not at the latest release's version", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: '{ "version": "0.1.0-pre.4" }\n',
      tags: TAGS,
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
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\bpackage\.json\b[^\n]*\b0\.1\.0-pre\.4\b[^\n]*\bv0\.1\.0-pre\.3\b[^\n]*\b0\.1\.0-pre\.3\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses when the changelog already has the next version", () => {
    const run = runWith({
      arguments: [],
      changelog: `${CHANGELOG}\n## 0.1.0-pre.4\n`,
      manifest: MANIFEST,
      tags: TAGS,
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
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\bCHANGELOG\.md\b[^\n]*\b0\.1\.0-pre\.4\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses when no release tag is merged", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["backup-pre1-before-rewrite"],
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: run.fileWrites, errors: run.errors, exits: run.exits }).toEqual({
      fileWrites: [],
      errors: [[{ text: expect.stringMatching(/^release-pull-request: [^\n]+\n$/u) }]],
      exits: [[{ code: 1 }]],
    });
  });
});

describe("runReleasePullRequest refusing a history that is not linear", () => {
  it("refuses, naming each merge commit, when the history since the tag is not linear", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [
        { parentCount: 1, message: "fix: one (#41)" },
        { parentCount: 2, message: "Merge remote-tracking branch 'origin/main' into a-branch" },
      ],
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
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: \D*\bv0\.1\.0-pre\.3\b[^\d\n]*"Merge remote-tracking branch 'origin\/main' into a-branch"/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });
});

describe("runReleasePullRequest counting the merge commits it refuses", () => {
  it("counts several merge commits and names each in order", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: TAGS,
      commits: [
        { parentCount: 2, message: "Merge one" },
        { parentCount: 2, message: "Merge two" },
      ],
      lineCommits: COMMITS,
    });

    expect(run.errors).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: \D*\bv0\.1\.0-pre\.3\b[^\d\n]*\b2\b[^\n]*"Merge one"[^\n]*"Merge two"/u,
          ),
        },
      ],
    ]);
  });
});

describe("runReleasePullRequest with nothing to release", () => {
  it("tells a line with no change apart from a release with none that stays on its channel", () => {
    const nothingSinceLatest = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["v1.0.0"],
      commits: [],
      lineCommits: COMMITS,
    });
    const nothingInLine = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: MANIFEST,
      tags: ["v1.0.0"],
      commits: [],
      lineCommits: [],
    });

    expect(nothingSinceLatest.errors).not.toEqual(nothingInLine.errors);
  });
});

describe("runReleasePullRequest putting back what it wrote", () => {
  const WRITTEN: ReturnType<FileTextPort["write"]> = { outcome: "ok", value: undefined };
  const REFUSED: ReturnType<FileTextPort["write"]> = {
    outcome: "failed",
    error: { kind: "unwritable", path: "/repo/package.json", detail: "EACCES" },
  };

  it("names the file it could not put back", () => {
    const exists = vi.fn<FileTextPort["exists"]>();
    const history = {
      mergedTags: vi
        .fn<GitHistoryPort["mergedTags"]>()
        .mockReturnValue({ outcome: "ok", value: TAGS }),
      commitsAfter: vi
        .fn<GitHistoryPort["commitsAfter"]>()
        .mockReturnValue({ outcome: "ok", value: COMMITS }),
    };
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValueOnce(WRITTEN)
      .mockReturnValueOnce(REFUSED)
      .mockReturnValueOnce(REFUSED);

    const run = runWithPorts({
      arguments: [],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
          .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG }),
        exists,
        write: write,
      },
      history,
    });

    expect(run.errors).toEqual([
      [
        {
          text: expect.stringMatching(
            /^release-pull-request: [^\n]*\/repo\/package\.json\b[^\n]*\bEACCES\b[^\n]*\/repo\/CHANGELOG\.md\b/u,
          ),
        },
      ],
    ]);
  });

  it("says something different when nothing changed, when it restored and when it could not", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
      .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG })
      .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
      .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG })
      .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
      .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG });
    const exists = vi.fn<FileTextPort["exists"]>();
    const history = {
      mergedTags: vi
        .fn<GitHistoryPort["mergedTags"]>()
        .mockReturnValue({ outcome: "ok", value: TAGS }),
      commitsAfter: vi
        .fn<GitHistoryPort["commitsAfter"]>()
        .mockReturnValue({ outcome: "ok", value: COMMITS }),
    };
    const untouchedWrite = vi.fn<FileTextPort["write"]>().mockReturnValueOnce(REFUSED);
    const restoredWrite = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValueOnce(WRITTEN)
      .mockReturnValueOnce(REFUSED)
      .mockReturnValueOnce(WRITTEN);
    const strandedWrite = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValueOnce(WRITTEN)
      .mockReturnValueOnce(REFUSED)
      .mockReturnValueOnce(REFUSED);

    const untouched = runWithPorts({
      arguments: [],
      fileText: { read, exists, write: untouchedWrite },
      history,
    });
    const restored = runWithPorts({
      arguments: [],
      fileText: { read, exists, write: restoredWrite },
      history,
    });
    const stranded = runWithPorts({
      arguments: [],
      fileText: { read, exists, write: strandedWrite },
      history,
    });

    expect(untouched.errors).not.toEqual(restored.errors);
    expect(untouched.errors).not.toEqual(stranded.errors);
    expect(restored.errors).not.toEqual(stranded.errors);
  });
});

describe("runReleasePullRequest refusing on failures and usage", () => {
  it("refuses when git fails", () => {
    const run = runWithPorts({
      arguments: [],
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

    expect({ fileWrites: run.fileWrites, errors: run.errors, exits: run.exits }).toEqual({
      fileWrites: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\bgit log\b[^\n]*\bfatal: bad revision\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses when package.json has no version it can read", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: '{ "private": true }\n',
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ errors: run.errors, exits: run.exits }).toEqual({
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\bpackage\.json\b[^\n:]*: .*\bversion\b/su,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("restores every file it wrote when a later write fails", () => {
    const run = runWithPorts({
      arguments: [],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: MANIFEST })
          .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi
          .fn<FileTextPort["write"]>()
          .mockReturnValueOnce({ outcome: "ok", value: undefined })
          .mockReturnValueOnce({
            outcome: "failed",
            error: { kind: "unwritable", path: "/repo/package.json", detail: "EACCES" },
          })
          .mockReturnValueOnce({ outcome: "ok", value: undefined }),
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

    expect({
      fileWrites: run.fileWrites,
      writes: run.writes,
      errors: run.errors,
      exits: run.exits,
    }).toEqual({
      fileWrites: [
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
      ],
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\/repo\/package\.json\b[^\n]*\bEACCES\b.+/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses a package.json that holds the version field more than once", () => {
    const run = runWith({
      arguments: [],
      changelog: CHANGELOG,
      manifest: '{\n  "version": "0.1.0-pre.3",\n  "config": { "version": "0.1.0-pre.3" }\n}\n',
      tags: TAGS,
      commits: COMMITS,
      lineCommits: COMMITS,
    });

    expect({ fileWrites: run.fileWrites, errors: run.errors, exits: run.exits }).toEqual({
      fileWrites: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\bpackage\.json\b[^\n]*"version": "0\.1\.0-pre\.3"/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("refuses when a file cannot be read", () => {
    const run = runWithPorts({
      arguments: [],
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

    expect({
      reads: run.reads,
      fileWrites: run.fileWrites,
      errors: run.errors,
      exits: run.exits,
    }).toEqual({
      reads: [[{ path: "/repo/package.json" }], [{ path: "/repo/CHANGELOG.md" }]],
      fileWrites: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-pull-request: [^\n]*\/repo\/CHANGELOG\.md\b[^\n]*\bENOENT\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it.each([[["beta"]], [["stable", "stable"]]])(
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

describe("runReleasePullRequest unable to find the repository", () => {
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
      named: /^release-pull-request: [^\n]*\bno such module\b/u,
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
      named: /^release-pull-request: [^\n]*\/unusable\/root\b/u,
    },
  ])("names what failed when $failing, and reads nothing", ({ stubbed, named }) => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    runReleasePullRequest({
      process: processPort,
      path: stubbed,
      fileText,
      history: {
        mergedTags: vi.fn<GitHistoryPort["mergedTags"]>(),
        commitsAfter: vi.fn<GitHistoryPort["commitsAfter"]>(),
      },
      moduleUrl: MODULE_URL,
    });

    const run = {
      reads: vi.mocked(fileText.read).mock.calls,
      errors: vi.mocked(processPort.writeError).mock.calls,
      exits: vi.mocked(processPort.exitWith).mock.calls,
    };

    expect(run).toEqual({
      reads: [],
      errors: [[{ text: expect.stringMatching(named) }]],
      exits: [[{ code: 1 }]],
    });
  });
});
