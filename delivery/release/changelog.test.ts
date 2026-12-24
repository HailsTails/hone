import { describe, expect, it } from "vitest";

import { changeEntryOf } from "../commit-subject/conventional-subject.ts";
import { changelogWithFoldedSection, changelogWithSection } from "./changelog.ts";

describe("changelogWithSection", () => {
  const INTRO = "# Changelog\n\nIntro.\n";

  it("puts the new section above the newest one", () => {
    const changelog = changelogWithSection({
      changelog: `${INTRO}\n## 0.1.0\n\nOld.\n`,
      version: "0.1.1",
      section: "## 0.1.1\n\nNew.\n",
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: `# Changelog\n\nIntro.\n\n## 0.1.1\n\nNew.\n\n## 0.1.0\n\nOld.\n`,
    });
  });

  it("appends the section to a changelog with no sections yet", () => {
    const changelog = changelogWithSection({
      changelog: INTRO,
      version: "0.1.0",
      section: "## 0.1.0\n\nNew.\n",
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: `# Changelog\n\nIntro.\n\n## 0.1.0\n\nNew.\n`,
    });
  });

  it("refuses a version the changelog already has", () => {
    const changelog = changelogWithSection({
      changelog: `${INTRO}\n## 0.1.1\n\nOld.\n`,
      version: "0.1.1",
      section: "## 0.1.1\n",
    });

    expect(changelog).toEqual({
      outcome: "failed",
      error: expect.stringMatching(/\bCHANGELOG\.md\b[^\n]*\b0\.1\.1\b/u),
    });
  });
});

describe("changelogWithFoldedSection", () => {
  const INTRO = "# Changelog\n\nIntro.\n";

  const PRE_RELEASES =
    "## 2.0.0-pre.2\n\n### Fixes\n\n- carry a carve-out (#352)\n- point imports (#353)\n\n### Other changes\n\n- trim pages (#347)\n\n## 2.0.0-pre.1\n\n### Breaking changes\n\n- move into layers (#318)\n\n### Features\n\n- one address (#206)\n\n### Fixes\n\n- an older fix (#300)\n";

  it("folds every pre-release section of the version into its one section, in the fixed group order, oldest first within a group", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.3\n\n### Fixes\n\n- index once (#365)\n\n${PRE_RELEASES}\n## 1.0.0\n\nOld.\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [changeEntryOf({ message: "fix: last fix (#370)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 2.0.0\n\n### Breaking changes\n\n- move into layers (#318)\n\n### Features\n\n- one address (#206)\n\n### Fixes\n\n- an older fix (#300)\n- carry a carve-out (#352)\n- point imports (#353)\n- index once (#365)\n- last fix (#370)\n\n### Other changes\n\n- trim pages (#347)\n\n## 1.0.0\n\nOld.\n`,
        folded: 7,
      },
    });
  });

  it("lists a pull request once, by its number, when a pre-release section and the new entries both hold it", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.1\n\n### Fixes\n\n- one (#1)\n- three (#3)\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [
        changeEntryOf({ message: "fix: one, reworded (#1)" }),
        changeEntryOf({ message: "fix: two (#2)" }),
      ],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 2.0.0\n\n### Fixes\n\n- three (#3)\n- one, reworded (#1)\n- two (#2)\n`,
        folded: 1,
      },
    });
  });

  it("lists a pull request once when two pre-release sections both hold it", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.2\n\n### Fixes\n\n- one again (#1)\n\n## 2.0.0-pre.1\n\n### Fixes\n\n- one (#1)\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [changeEntryOf({ message: "fix: two (#2)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 2.0.0\n\n### Fixes\n\n- one again (#1)\n- two (#2)\n`,
        folded: 1,
      },
    });
  });

  it("keeps every new entry, repeated subjects included", () => {
    const same = changeEntryOf({ message: "chore: same" });

    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 1.0.0\n\nOld.\n`,
      version: "1.0.1",
      channel: "stable",
      entries: [same, same],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 1.0.1\n\n### Other changes\n\n- same\n- same\n\n## 1.0.0\n\nOld.\n`,
        folded: 0,
      },
    });
  });

  it("folds the pre-release sections of every version the line passed through", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 1.1.0-pre.1\n\n### Features\n\n- add (#2)\n\n## 1.0.1-pre.1\n\n### Fixes\n\n- mend (#1)\n\n## 1.0.0\n\nOld.\n`,
      version: "1.1.0",
      channel: "stable",
      entries: [changeEntryOf({ message: "fix: last (#3)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 1.1.0\n\n### Features\n\n- add (#2)\n\n### Fixes\n\n- mend (#1)\n- last (#3)\n\n## 1.0.0\n\nOld.\n`,
        folded: 2,
      },
    });
  });

  it("leaves the pre-release sections below the newest stable section alone", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 1.0.0\n\nOld.\n\n## 0.1.0-pre.1\n\n### Fixes\n\n- kept (#1)\n`,
      version: "1.0.1",
      channel: "stable",
      entries: [changeEntryOf({ message: "fix: new (#2)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 1.0.1\n\n### Fixes\n\n- new (#2)\n\n## 1.0.0\n\nOld.\n\n## 0.1.0-pre.1\n\n### Fixes\n\n- kept (#1)\n`,
        folded: 0,
      },
    });
  });

  it("leaves the pre-release sections below a heading that names no version alone", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## Unreleased\n\nNotes.\n\n## 0.1.0-pre.1\n\n### Fixes\n\n- kept (#1)\n`,
      version: "1.0.1",
      channel: "stable",
      entries: [changeEntryOf({ message: "fix: new (#2)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 1.0.1\n\n### Fixes\n\n- new (#2)\n\n## Unreleased\n\nNotes.\n\n## 0.1.0-pre.1\n\n### Fixes\n\n- kept (#1)\n`,
        folded: 0,
      },
    });
  });

  it("keeps every folded entry that names no pull request, repeated ones included", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.2\n\n### Other changes\n\n- same\n\n## 2.0.0-pre.1\n\n### Other changes\n\n- same\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [changeEntryOf({ message: "chore: same" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 2.0.0\n\n### Other changes\n\n- same\n- same\n- same\n`,
        folded: 2,
      },
    });
  });

  it("folds nothing into a pre-release", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.1\n\n### Fixes\n\n- one (#1)\n`,
      version: "2.0.0-pre.2",
      channel: "pre-release",
      entries: [changeEntryOf({ message: "fix: two (#2)" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n\n## 2.0.0-pre.2\n\n### Fixes\n\n- two (#2)\n\n## 2.0.0-pre.1\n\n### Fixes\n\n- one (#1)\n`,
        folded: 0,
      },
    });
  });

  it("groups the new entries under fixed headings in a fixed order, keeping their order within each", () => {
    const changelog = changelogWithFoldedSection({
      changelog: INTRO,
      version: "0.2.0-pre.1",
      channel: "pre-release",
      entries: [
        changeEntryOf({ message: "chore: tidy the scripts (#30)" }),
        changeEntryOf({ message: "fix(audit): read CRLF files (#31)" }),
        changeEntryOf({ message: "feat(eslint)!: rename the plugin namespace (#32)" }),
        changeEntryOf({ message: "feat: add a report output (#33)" }),
        changeEntryOf({ message: "perf: cache the projection (#34)" }),
        changeEntryOf({ message: "Keep versions out of the docs (#20)" }),
      ],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n
## 0.2.0-pre.1

### Breaking changes

- eslint: rename the plugin namespace (#32)

### Features

- add a report output (#33)

### Fixes

- audit: read CRLF files (#31)
- cache the projection (#34)

### Other changes

- tidy the scripts (#30)
- Keep versions out of the docs (#20)
`,
        folded: 0,
      },
    });
  });

  it("lists a new subject that is not conventional but carries a breaking footer under breaking changes", () => {
    const changelog = changelogWithFoldedSection({
      changelog: INTRO,
      version: "2.0.0-pre.1",
      channel: "pre-release",
      entries: [
        changeEntryOf({ message: "Merge pull request #7\n\nBREAKING CHANGE: renamed a key" }),
      ],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n
## 2.0.0-pre.1

### Breaking changes

- Merge pull request #7
`,
        folded: 0,
      },
    });
  });

  it("leaves out headings with no new entries", () => {
    const changelog = changelogWithFoldedSection({
      changelog: INTRO,
      version: "1.0.1-pre.1",
      channel: "pre-release",
      entries: [changeEntryOf({ message: "fix: one" })],
    });

    expect(changelog).toEqual({
      outcome: "ok",
      value: {
        text: `# Changelog\n\nIntro.\n
## 1.0.1-pre.1

### Fixes

- one
`,
        folded: 0,
      },
    });
  });

  it("refuses a version the changelog already has", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0\n\nOld.\n\n## 2.0.0-pre.1\n\n### Fixes\n\n- one (#1)\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [],
    });

    expect(changelog).toEqual({
      outcome: "failed",
      error: expect.stringMatching(/\bCHANGELOG\.md\b[^\n]*\b2\.0\.0\b/u),
    });
  });

  it("refuses a pre-release section with a group it cannot place", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.1\n\n### Notes\n\n- one (#1)\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [],
    });

    expect(changelog).toEqual({
      outcome: "failed",
      error: expect.stringMatching(/## 2\.0\.0-pre\.1\b[^#"\n]*\bNotes\b/u),
    });
  });

  it("refuses a pre-release section with a line that is neither a group nor an entry", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.1\n\nProse.\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [],
    });

    expect(changelog).toEqual({
      outcome: "failed",
      error: expect.stringMatching(/## 2\.0\.0-pre\.1\b[^\n]*"Prose\."/u),
    });
  });

  it("refuses a pre-release section with an entry before any group heading", () => {
    const changelog = changelogWithFoldedSection({
      changelog: `${INTRO}\n## 2.0.0-pre.1\n\n- one (#1)\n`,
      version: "2.0.0",
      channel: "stable",
      entries: [],
    });

    expect(changelog).toEqual({
      outcome: "failed",
      error: expect.stringMatching(/## 2\.0\.0-pre\.1\b[^\n]*"- one \(#1\)"/u),
    });
  });
});
