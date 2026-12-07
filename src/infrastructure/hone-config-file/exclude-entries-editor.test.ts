import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { excludeEntriesEditor } from "./exclude-entries-editor.ts";

describe("excludeEntriesEditor", () => {
  it("removes each named entry, every copy of it, and leaves every other byte as it was", () => {
    const text =
      '{\n  "version": 2,\n  "exclude": [\n    "dist",\n    "src/vendored",\n    "dist",\n    "coverage"\n  ],\n  "checks": {}\n}\n';
    const entries = everyOk({ entries: ["dist", "coverage"] as const, resolve: createRepoPath });
    assert(entries.outcome === "ok");

    const edited = excludeEntriesEditor.remove({
      text,
      entries: entries.value,
    });

    expect(edited).toBe(
      '{\n  "version": 2,\n  "exclude": [\n    "src/vendored"\n  ],\n  "checks": {}\n}\n',
    );
  });

  it("leaves an emptied list in place", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = excludeEntriesEditor.remove({ text, entries: [dist.value] });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("empties a list whose every entry is named", () => {
    const text = '{ "version": 2, "exclude": ["dist", "coverage"], "checks": {} }';
    const entries = everyOk({ entries: ["coverage", "dist"] as const, resolve: createRepoPath });
    assert(entries.outcome === "ok");

    const edited = excludeEntriesEditor.remove({
      text,
      entries: entries.value,
    });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("leaves the text as it was when no entry is named in it", () => {
    const text = '{ "version": 2, "exclude": ["src/vendored"], "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = excludeEntriesEditor.remove({ text, entries: [dist.value] });

    expect(edited).toBe('{ "version": 2, "exclude": ["src/vendored"], "checks": {} }');
  });

  it("leaves a settings file without an exclude list as it was", () => {
    const text = '{ "version": 2, "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = excludeEntriesEditor.remove({ text, entries: [dist.value] });

    expect(edited).toBe('{ "version": 2, "checks": {} }');
  });

  it("leaves a settings file that is not JSON as it was", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} ';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = excludeEntriesEditor.remove({ text, entries: [dist.value] });

    expect(edited).toBe('{ "version": 2, "exclude": ["dist"], "checks": {} ');
  });

  it("leaves an exclude list nested below the top level as it was", () => {
    const text = '{ "version": 2, "checks": { "exclude": ["dist"] } }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = excludeEntriesEditor.remove({ text, entries: [dist.value] });

    expect(edited).toBe('{ "version": 2, "checks": { "exclude": ["dist"] } }');
  });
});
