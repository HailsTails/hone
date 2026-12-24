import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { settingsListEditor } from "./settings-list-editor.ts";

describe("settingsListEditor", () => {
  it("removes each named fixtures entry and leaves the exclude list as it was", () => {
    const text =
      '{\n  "exclude": ["dist"],\n  "fixtures": [\n    "test-data",\n    "samples",\n    "golden"\n  ]\n}\n';

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [], fixtures: ["test-data", "golden"] },
    });

    expect(edited).toBe('{\n  "exclude": ["dist"],\n  "fixtures": [\n    "samples"\n  ]\n}\n');
  });

  it("removes from both lists in one edit", () => {
    const text = '{ "exclude": ["dist", "coverage"], "fixtures": ["test-data"], "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: ["test-data"] },
    });

    expect(edited).toBe('{ "exclude": ["coverage"], "fixtures": [], "checks": {} }');
  });

  it("leaves an exclude entry named like a removed fixtures entry as it was", () => {
    const text = '{ "exclude": ["samples"], "fixtures": ["samples"] }';

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [], fixtures: ["samples"] },
    });

    expect(edited).toBe('{ "exclude": ["samples"], "fixtures": [] }');
  });

  it("removes each named entry, every copy of it, and leaves every other byte as it was", () => {
    const text =
      '{\n  "version": 2,\n  "exclude": [\n    "dist",\n    "src/vendored",\n    "dist",\n    "coverage"\n  ],\n  "checks": {}\n}\n';
    const entries = everyOk({ entries: ["dist", "coverage"] as const, resolve: createRepoPath });
    assert(entries.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: entries.value, fixtures: [] },
    });

    expect(edited).toBe(
      '{\n  "version": 2,\n  "exclude": [\n    "src/vendored"\n  ],\n  "checks": {}\n}\n',
    );
  });

  it("keeps the comment above the next kept exclude entry", () => {
    const text =
      '{\n  "exclude": [\n    "dist",\n    // coverage holds the reports\n    "coverage"\n  ]\n}\n';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe(
      '{\n  "exclude": [\n    // coverage holds the reports\n    "coverage"\n  ]\n}\n',
    );
  });

  it("keeps the comment above the next kept fixtures entry and removes the removed entry's own comment", () => {
    const text =
      '{\n  "fixtures": [\n    "old", // old samples\n    // keep holds the snapshots\n    "keep"\n  ]\n}\n';

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [], fixtures: ["old"] },
    });

    expect(edited).toBe(
      '{\n  "fixtures": [\n    // keep holds the snapshots\n    "keep"\n  ]\n}\n',
    );
  });

  it("removes a last entry's line with its comment and the comma before it", () => {
    const text = '{\n  "fixtures": [\n    "keep", // keep\n    "old" // old\n  ]\n}\n';

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [], fixtures: ["old"] },
    });

    expect(edited).toBe('{\n  "fixtures": [\n    "keep" // keep\n  ]\n}\n');
  });

  it("removes an entry sharing its line with the list's bracket up to that line's end", () => {
    const text = '{ "fixtures": ["old", // old\n    "keep"] }';

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [], fixtures: ["old"] },
    });

    expect(edited).toBe('{ "fixtures": [\n    "keep"] }');
  });

  it("leaves an emptied list in place", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("empties a list whose every entry is named", () => {
    const text = '{ "version": 2, "exclude": ["dist", "coverage"], "checks": {} }';
    const entries = everyOk({ entries: ["coverage", "dist"] as const, resolve: createRepoPath });
    assert(entries.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: entries.value, fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("leaves the text as it was when no entry is named in it", () => {
    const text = '{ "version": 2, "exclude": ["src/vendored"], "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "exclude": ["src/vendored"], "checks": {} }');
  });

  it("leaves a settings file without an exclude list as it was", () => {
    const text = '{ "version": 2, "checks": {} }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "checks": {} }');
  });

  it("leaves a settings file that is not JSON as it was", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} ';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "exclude": ["dist"], "checks": {} ');
  });

  it("keeps an entry that is not text beside a named entry it removes", () => {
    const text = '{ "exclude": [7, "dist"] }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "exclude": [7] }');
  });

  it("leaves an exclude setting that is not a list as it was", () => {
    const text = '{ "exclude": "dist" }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "exclude": "dist" }');
  });

  it("leaves an exclude list nested below the top level as it was", () => {
    const text = '{ "version": 2, "checks": { "exclude": ["dist"] } }';
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const edited = settingsListEditor.remove({
      text,
      removals: { exclude: [dist.value], fixtures: [] },
    });

    expect(edited).toBe('{ "version": 2, "checks": { "exclude": ["dist"] } }');
  });
});
