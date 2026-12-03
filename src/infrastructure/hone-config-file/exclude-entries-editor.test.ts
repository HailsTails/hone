import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { excludeEntriesEditor } from "./exclude-entries-editor.ts";

describe("excludeEntriesEditor", () => {
  it("removes each named entry, every copy of it, and leaves every other byte as it was", () => {
    const text =
      '{\n  "version": 2,\n  "exclude": [\n    "dist",\n    "src/vendored",\n    "dist",\n    "coverage"\n  ],\n  "checks": {}\n}\n';

    const edited = excludeEntriesEditor.remove({
      text,
      entries: [repoPathOf("dist"), repoPathOf("coverage")],
    });

    expect(edited).toBe(
      '{\n  "version": 2,\n  "exclude": [\n    "src/vendored"\n  ],\n  "checks": {}\n}\n',
    );
  });

  it("leaves an emptied list in place", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} }';

    const edited = excludeEntriesEditor.remove({ text, entries: [repoPathOf("dist")] });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("empties a list whose every entry is named", () => {
    const text = '{ "version": 2, "exclude": ["dist", "coverage"], "checks": {} }';

    const edited = excludeEntriesEditor.remove({
      text,
      entries: [repoPathOf("coverage"), repoPathOf("dist")],
    });

    expect(edited).toBe('{ "version": 2, "exclude": [], "checks": {} }');
  });

  it("leaves the text as it was when no entry is named in it", () => {
    const text = '{ "version": 2, "exclude": ["src/vendored"], "checks": {} }';

    const edited = excludeEntriesEditor.remove({ text, entries: [repoPathOf("dist")] });

    expect(edited).toBe('{ "version": 2, "exclude": ["src/vendored"], "checks": {} }');
  });

  it("leaves a settings file without an exclude list as it was", () => {
    const text = '{ "version": 2, "checks": {} }';

    const edited = excludeEntriesEditor.remove({ text, entries: [repoPathOf("dist")] });

    expect(edited).toBe('{ "version": 2, "checks": {} }');
  });

  it("leaves a settings file that is not JSON as it was", () => {
    const text = '{ "version": 2, "exclude": ["dist"], "checks": {} ';

    const edited = excludeEntriesEditor.remove({ text, entries: [repoPathOf("dist")] });

    expect(edited).toBe('{ "version": 2, "exclude": ["dist"], "checks": {} ');
  });

  it("leaves an exclude list nested below the top level as it was", () => {
    const text = '{ "version": 2, "checks": { "exclude": ["dist"] } }';

    const edited = excludeEntriesEditor.remove({ text, entries: [repoPathOf("dist")] });

    expect(edited).toBe('{ "version": 2, "checks": { "exclude": ["dist"] } }');
  });
});
